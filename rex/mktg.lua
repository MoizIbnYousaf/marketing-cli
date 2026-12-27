-- Marketing Studio and Marketing OS native Rex integration for Rex 1.0.1 and Rex 1.1+.
-- Usage in ~/.config/rex/init.lua:
--   require("mktg")
-- Or with defaults:
--   require("mktg").setup{ project = "~/work/my-app", agent = "claude" }

local home = os.getenv("HOME") or ""

local function script_dir()
  if type(debug) ~= "table" or type(debug.getinfo) ~= "function" then
    return nil
  end
  local info = debug.getinfo(1, "S")
  local src = info and info.source or ""
  return src:match("^@?(/.*)/[^/]+$")
end

local MODULE_DIR = script_dir()

-- Ensure sibling mktg_radar.lua is resolvable when needed as fallback.
if MODULE_DIR and type(package) == "table" and type(package.path) == "string" then
  local pattern = MODULE_DIR .. "/?.lua"
  if not package.path:find(pattern, 1, true) then
    package.path = pattern .. ";" .. package.path
  end
end

local function file_exists(path)
  if type(path) ~= "string" or path == "" then return false end
  local f = io.open(path, "rb")
  if f then
    f:close()
    return true
  end
  return false
end

local function expand_home(path)
  if type(path) ~= "string" then return nil end
  if path == "~" then return home end
  if path:sub(1, 2) == "~/" and home ~= "" then
    return home .. path:sub(2)
  end
  return path
end

local function find_on_path(name)
  local path_env = os.getenv("PATH") or ""
  for dir in path_env:gmatch("[^:]+") do
    if dir:sub(1, 1) == "/" then
      local candidate = dir .. "/" .. name
      if file_exists(candidate) then return candidate end
    end
  end
  return nil
end

local function find_bin(override, env_name, candidates, fallback, search_path_name)
  if type(override) == "string" and override ~= "" then return expand_home(override) end
  local from_env = env_name and os.getenv(env_name) or nil
  if type(from_env) == "string" and from_env ~= "" then return expand_home(from_env) end
  for _, p in ipairs(candidates) do
    if file_exists(p) then return p end
  end
  if search_path_name then
    local on_path = find_on_path(search_path_name)
    if on_path then return on_path end
  end
  return fallback
end

local state = {
  project = nil,
  mktg = nil,
  opener = nil,
  radar_bridge = nil,
  agent = "codex",
  theme = "auto",
}

local function resolve_project(ctx, args)
  local project = (args and args.project) or state.project
  if project and project ~= "" then return expand_home(project) end
  -- The server may have been started in a different project. Terminal
  -- programs need not emit OSC 7, so ask for the foreground process first.
  if ctx.block_id then
    local response = rex.block.call("com.superlogical.terminal", "process", {
      session_id = ctx.session_id, block_id = ctx.block_id,
    })
    local cwd = response and ((response.foreground and response.foreground.cwd)
                             or (response.child and response.child.cwd))
    if cwd and cwd ~= "" then return cwd end
  end
  local env = os.getenv("MKTG_PROJECT_ROOT")
  if env and env ~= "" then return env end
  error("Focus a project terminal or supply the project directory", 0)
end

local function resolve_mktg()
  local candidates = {}
  if home ~= "" then candidates[#candidates + 1] = home .. "/.local/bin/mktg" end
  if MODULE_DIR then candidates[#candidates + 1] = MODULE_DIR .. "/../blood/bin/mktg" end
  candidates[#candidates + 1] = "/opt/homebrew/bin/mktg"
  candidates[#candidates + 1] = "/usr/local/bin/mktg"
  return find_bin(state.mktg, "MKTG_BIN", candidates, "mktg", "mktg")
end

local function resolve_opener()
  local candidates = {}
  if MODULE_DIR then candidates[#candidates + 1] = MODULE_DIR .. "/mktg-radar-open" end
  if home ~= "" then
    candidates[#candidates + 1] = home .. "/.local/bin/mktg-radar-open"
    candidates[#candidates + 1] = home .. "/.config/rex/mktg-radar-open"
  end
  candidates[#candidates + 1] = "/opt/homebrew/bin/mktg-radar-open"
  candidates[#candidates + 1] = "/usr/local/bin/mktg-radar-open"
  return find_bin(state.opener, "MKTG_REX_OPENER", candidates, nil)
end

local function resolve_radar_bridge()
  local candidates = {}
  if MODULE_DIR then candidates[#candidates + 1] = MODULE_DIR .. "/mktg-radar" end
  if home ~= "" then candidates[#candidates + 1] = home .. "/.local/bin/mktg-radar" end
  candidates[#candidates + 1] = "/opt/homebrew/bin/mktg-radar"
  candidates[#candidates + 1] = "/usr/local/bin/mktg-radar"
  return find_bin(state.radar_bridge, "MKTG_RADAR_BRIDGE", candidates, nil)
end

-- Palette actions surface a raised error. A deferred block callback has
-- already returned to its caller and must report the failure in the Radar.
local function layout_result(result, err)
  if not err then return result end
  if rex.block_type then return nil, "Could not open a Studio pane" end
  error(err, 0)
end

local function open_layout(ctx, layout, label, split)
  if split and ctx.block_id then
    local valid = { right = "horizontal", left = "horizontal", above = "vertical", below = "vertical" }
    local dir = valid[split]
    if not dir then
      error("split must be right, left, above, or below", 0)
    end
    return layout_result(rex.session.new_split{
      anchor_id = ctx.block_id,
      session_id = ctx.session_id,
      direction = dir,
      side = (split == "right" or split == "below") and "after" or "before",
      focus = true,
      layout = layout,
    })
  end
  return layout_result(rex.session.new_window{
    session_id = ctx.session_id,
    layout = layout,
    window_label = label,
  })
end

-- Both the palette and the legacy Lua block use this path. A project owns
-- one window. A second invocation should take the person to that window.
local terminal = "com.superlogical.terminal"
local function same_studio(session, block, project)
  local ids = { session_id = session, block_id = block }
  local status = rex.block.call(terminal, "program_status", ids)
  for _, record in ipairs(status and status.records or {}) do
    if record.app == "mktg" then
      local report = rex.block.call(terminal, "program_resume_records", ids)
      for _, item in ipairs(report and report.records or {}) do
        local cmd = item.command or {}
        if item.chosen and cmd[1] == "mktg" and cmd[2] == "studio" and cmd[3] == "--rex"
            and cmd[4] == "--project" and cmd[5] == project then
          return true
        end
      end
    end
  end
  return false
end

local function focus(session, id)
  if not id or id == "" then return false end
  local result = rex.session.focus_block{ session_id = session, block_id = id }
  return result ~= nil
end

local function studio_in(session, project, hint)
  -- A remembered pane can already be closed. Only query placed terminals
  -- and recheck the signed project even when the hint is still present.
  local list = rex.session.list_blocks{ session_id = session }
  if not list then return nil, "Could not check the other panes" end
  local others = {}
  for _, row in ipairs(list.blocks or {}) do
    if row.placement == "placed" and row.creator_name == terminal then
      if row.block_id == hint then
        if same_studio(session, hint, project) then return hint end
      else
        others[#others + 1] = row.block_id
      end
    end
  end
  for _, block in ipairs(others) do
    if same_studio(session, block, project) then return block end
  end
end

-- A direct command still defaults to a login shell in a Lua layout.
-- The resulting "-mktg" argv[0] fails Rex's program identity check when
-- restoring a signed Studio command. Keep the existing trust rule intact.
local function studio_terminal(project, command)
  return rex.layout.block{
    flavor = "com.superlogical.terminal.shell",
    options = { cwd = project, command = command, shell = "none", login = false },
  }
end

local function open_studio(ctx, project, mktg, path, split, hint, current)
  local session = ctx.session_id
  local existing, err = studio_in(session, project, hint)
  -- Radar can receive another selection while checking the signed owner.
  if current and not current() then return nil end
  if err then return nil, err end
  if existing then
    if not focus(session, existing) then return nil, "Studio has closed" end
    if current and not current() then return nil end
    if path and path ~= "" then
      local page = path:gsub("^/", "")
      if page == "" then page = "for-you" end
      local request = rex.json.encode({ page = page })
      local path_env = rex.exec.login_path and rex.exec.login_path() or os.getenv("PATH")
      local result = rex.exec({ mktg, "studio", "do", "screen.open", "--as", "radar",
                                "--input", request, "--json" },
                              { cwd = project, timeout = 5, stderr = false,
                                env = { PATH = path_env } })
      if not result or not result.ok then return nil, "Could not open that Studio view" end
    end
    return { block_ids = { existing }, reused = true }
  end
  if mktg:sub(1, 1) == "/" and not file_exists(mktg) then return nil, "Could not open a Studio pane" end
  local cmd = { mktg, "studio", "--rex", "--project", project }
  if path and path ~= "" then
    cmd[#cmd + 1] = "--page"
    cmd[#cmd + 1] = path
  end
  return open_layout(ctx, studio_terminal(project, cmd), "Marketing Studio", split)
end

-- The Lua fallback plugin has a separate runtime. Importing navigation helpers
-- there must never register more palette actions or a second plugin.
if rex.block_type then
  return { open_studio = open_studio, focus = focus, same_studio = same_studio }
end

-- One server can register a plugin name only once. Rex 1.1 accepts a
-- duplicate with a warning and silently keeps the first owner. If the
-- active Rex config already registers plugin "com.moiz.mktg" or block
-- type "com.moiz.mktg.radar" in another file (regardless of filename),
-- yield ownership even when mktg loads first.
local SELF_PATH = (type(debug) == "table" and type(debug.getinfo) == "function")
  and ((debug.getinfo(1, "S") or {}).source or ""):match("^@?(.*)$")
  or nil

local function path_basename(path)
  return (path or ""):match("([^/]+)$") or ""
end

local function path_dirname(path)
  return (path or ""):match("^(.+)/[^/]+$")
end

local function is_own_file(path)
  if type(path) ~= "string" or path == "" then return true end
  if SELF_PATH and path == SELF_PATH then return true end
  local base = path_basename(path)
  return base == "mktg.lua" or base == "mktg_radar.lua"
end

local function strip_lua_comments(src)
  local out = {}
  local i, n = 1, #src
  while i <= n do
    local c = src:sub(i, i)
    if c == '"' or c == "'" then
      local q = c
      local j = i + 1
      while j <= n do
        local ch = src:sub(j, j)
        if ch == "\\" then
          j = j + 2
        elseif ch == q then
          j = j + 1
          break
        else
          j = j + 1
        end
      end
      out[#out + 1] = src:sub(i, j - 1)
      i = j
    elseif src:sub(i, i + 1) == "--" then
      local eq = src:match("^%[(=*)%[", i + 2)
      if eq then
        local close = "]" .. eq .. "]"
        local _, e = src:find(close, i + 2 + #eq + 2, true)
        out[#out + 1] = " "
        i = e and (e + 1) or (n + 1)
      else
        local nl = src:find("\n", i + 2, true)
        if nl then
          out[#out + 1] = "\n"
          i = nl + 1
        else
          i = n + 1
        end
      end
    elseif c == "[" then
      local eq = src:match("^%[(=*)%[", i)
      if eq then
        local close = "]" .. eq .. "]"
        local _, e = src:find(close, i + #eq + 2, true)
        if e then
          out[#out + 1] = src:sub(i, e)
          i = e + 1
        else
          out[#out + 1] = src:sub(i)
          i = n + 1
        end
      else
        out[#out + 1] = c
        i = i + 1
      end
    else
      out[#out + 1] = c
      i = i + 1
    end
  end
  return table.concat(out)
end

local function extract_table_body(src, open_pos)
  if src:sub(open_pos, open_pos) ~= "{" then return nil, open_pos end
  local depth, i, n = 0, open_pos, #src
  while i <= n do
    local c = src:sub(i, i)
    if c == '"' or c == "'" then
      local q = c
      i = i + 1
      while i <= n do
        local ch = src:sub(i, i)
        if ch == "\\" then
          i = i + 2
        elseif ch == q then
          i = i + 1
          break
        else
          i = i + 1
        end
      end
    elseif c == "[" then
      local eq = src:match("^%[(=*)%[", i)
      if eq then
        local _, e = src:find("]" .. eq .. "]", i + #eq + 2, true)
        i = e and (e + 1) or (n + 1)
      else
        i = i + 1
      end
    elseif c == "{" then
      depth = depth + 1
      i = i + 1
    elseif c == "}" then
      depth = depth - 1
      if depth == 0 then
        return src:sub(open_pos + 1, i - 1), i + 1
      end
      i = i + 1
    else
      i = i + 1
    end
  end
  return nil, n + 1
end

local function table_has_name(body, wanted)
  local depth, i, n = 0, 1, #body
  while i <= n do
    local c = body:sub(i, i)
    if c == '"' or c == "'" then
      local q = c
      i = i + 1
      while i <= n do
        local ch = body:sub(i, i)
        if ch == "\\" then i = i + 2
        elseif ch == q then i = i + 1; break
        else i = i + 1 end
      end
    elseif c == "{" then
      depth = depth + 1
      i = i + 1
    elseif c == "}" then
      if depth > 0 then depth = depth - 1 end
      i = i + 1
    elseif depth == 0 then
      local s, e, val = body:find([=[^%f[%w_]name%s*=%s*["']([^"']+)["']]=], i)
      if s and (i == 1 or not body:sub(i - 1, i - 1):match("[%w_]")) then
        if val == wanted then return true end
        i = e + 1
      else
        i = i + 1
      end
    else
      i = i + 1
    end
  end
  return false
end

local function source_registers_radar(clean)
  local pos = 1
  while true do
    local s, e, kind = clean:find("%f[%w_]rex%s*%.%s*(plugin)%s*%(?%s*{", pos)
    local bs, be, bkind = clean:find("%f[%w_]rex%s*%.%s*(block_type)%s*%(?%s*{", pos)
    if bs and (not s or bs < s) then s, e, kind = bs, be, bkind end
    if not s then return false end
    local body, next_pos = extract_table_body(clean, e)
    if body then
      local wanted = (kind == "plugin") and "com.moiz.mktg" or "com.moiz.mktg.radar"
      if table_has_name(body, wanted) then return true end
      pos = next_pos
    else
      pos = e + 1
    end
  end
end

local function rex_config_dir()
  local override = os.getenv("MKTG_REX_CONFIG_DIR")
  if type(override) == "string" and override ~= "" then return override end
  local xdg = os.getenv("XDG_CONFIG_HOME")
  if type(xdg) == "string" and xdg ~= "" then return xdg .. "/rex" end
  if home ~= "" then return home .. "/.config/rex" end
  return nil
end

local function resolve_module_file(mod, caller_dir)
  if type(mod) ~= "string" or mod == "" or mod == "mktg" or mod == "mktg_radar" then return nil end
  local rel = mod:gsub("%.", "/")
  local dirs = {}
  if caller_dir and caller_dir ~= "" then dirs[#dirs + 1] = caller_dir end
  local cfg = rex_config_dir()
  if cfg and cfg ~= "" then dirs[#dirs + 1] = cfg end
  if MODULE_DIR and MODULE_DIR ~= "" then dirs[#dirs + 1] = MODULE_DIR end
  for _, d in ipairs(dirs) do
    local direct = d .. "/" .. rel .. ".lua"
    if file_exists(direct) then return direct end
    local nested = d .. "/" .. rel .. "/init.lua"
    if file_exists(nested) then return nested end
  end
  if type(package) == "table" and type(package.path) == "string" then
    for tmpl in package.path:gmatch("[^;]+") do
      local candidate = tmpl:gsub("%?", rel)
      if file_exists(candidate) then return candidate end
    end
  end
  return nil
end

local function file_registers_radar(path, visited, depth)
  if type(path) ~= "string" or path == "" or visited[path] or depth > 4 or is_own_file(path) then
    return false
  end
  visited[path] = true
  local fp = io.open(path, "r")
  if not fp then return false end
  local source = fp:read(262144) or ""
  fp:close()
  local clean = strip_lua_comments(source)
  if source_registers_radar(clean) then return true end
  local dir = path_dirname(path)
  for mod in clean:gmatch([=[%f[%w_]require%s*%(?%s*["']([^"']+)["']]=]) do
    if mod ~= "mktg" and mod ~= "mktg_radar" then
      local sub = resolve_module_file(mod, dir)
      if sub and file_registers_radar(sub, visited, depth + 1) then return true end
    end
  end
  for mod in clean:gmatch([=[%f[%w_]pcall%s*%(%s*require%s*,%s*["']([^"']+)["']]=]) do
    if mod ~= "mktg" and mod ~= "mktg_radar" then
      local sub = resolve_module_file(mod, dir)
      if sub and file_registers_radar(sub, visited, depth + 1) then return true end
    end
  end
  for raw in clean:gmatch([=[%f[%w_]dofile%s*%(?%s*["']([^"']+)["']]=]) do
    local target = expand_home(raw)
    if target and target:sub(1, 1) ~= "/" and dir then target = dir .. "/" .. target end
    if target and file_registers_radar(target, visited, depth + 1) then return true end
  end
  return false
end

local function host_radar()
  local visited = {}
  if type(package) == "table" and type(package.loaded) == "table" then
    for mod, loaded in pairs(package.loaded) do
      if type(mod) == "string" and loaded and mod ~= "mktg" and mod ~= "mktg_radar" then
        local mod_path = resolve_module_file(mod, MODULE_DIR)
        if mod_path and file_registers_radar(mod_path, visited, 0) then
          return true
        end
      end
    end
  end
  if not debug or not debug.getinfo then return false end
  for level = 3, 10 do
    local info = debug.getinfo(level, "S")
    if not info then break end
    local file = (info.source or ""):match("^@?(/.*%.lua)$")
    if file and not is_own_file(file) then
      if file_registers_radar(file, visited, 0) then return true end
      return false
    end
  end
  return false
end

local has_plugin = rex.plugin ~= nil
local host_owns_radar = has_plugin and host_radar()
local compiled_plugin = false
if rex.plugin and not host_owns_radar then
  local mktg_bin = resolve_mktg()
  -- Rex 1.1 external command plugins require an absolute executable path.
  -- Fall back to the Lua mktg_radar module only when no compiled binary is present.
  if type(mktg_bin) == "string" and mktg_bin:sub(1, 1) == "/" and file_exists(mktg_bin) then
    rex.plugin{ name = "com.moiz.mktg", command = { mktg_bin, "rex-plugin" } }
    compiled_plugin = true
  else
    rex.plugin{ name = "com.moiz.mktg", module = "mktg_radar" }
  end
end

-- Allow Rex Session Restore to resume native Marketing Studio panes cleanly.
if type(rex.set) == "function" and type(rex.match) == "table" and type(rex.match.under) == "function" then
  rex.set("resume.trust.mktg_studio", {
    command = { "mktg", "studio", { "--rex", "--tui" }, "--project", rex.match.under("~") },
    flags = {
      ["--page"] = { "keep", values = 1 },
      ["--scale"] = { "keep", values = 1 },
      ["--day"] = "keep",
      ["--night"] = "keep",
    },
  })
end

local function open_native_or_studio(ctx, args, flavor, label, fallback_page, extra_opts)
  local project = resolve_project(ctx, args)
  if has_plugin and compiled_plugin then
    local opts = {
      project = project,
      theme = (args and args.theme) or state.theme,
    }
    if extra_opts then
      for k, v in pairs(extra_opts) do opts[k] = v end
    end
    local layout = rex.layout.block{
      flavor = flavor,
      label = label,
      options = opts,
    }
    return open_layout(ctx, layout, label, args and args.split)
  end
  local result, err = open_studio(ctx, project, resolve_mktg(), fallback_page, args and args.split)
  if err then error(err, 0) end
  return result
end

rex.action{
  name = "mktg_studio_radar",
  title = "Marketing OS: Open Radar",
  category = "Marketing Studio",
  description = "View the approval queue, CMO status, and studio destinations in a native Blood block.",
  args = { project = "string?", split = "string?", studio = "string?", cmo = "string?", theme = "string?", filter = "string?" },
  run = function(ctx, args)
    local project = resolve_project(ctx, args)
    local layout
    if has_plugin then
      local opts = {
        project = project,
        session = ctx.session_id,
        mktg = resolve_mktg(),
        studio = args and args.studio,
        cmo = (args and args.cmo) or ctx.block_id,
        theme = (args and args.theme) or state.theme,
      }
      if args and args.filter then opts.filter = args.filter end
      local opener = resolve_opener()
      if opener then opts.opener = opener end
      layout = rex.layout.block{
        flavor = "com.moiz.mktg.radar",
        label = "Marketing Radar",
        options = opts,
      }
    else
      local bridge = resolve_radar_bridge()
      local preview = os.getenv("MKTG_REX_11_BIN") or (home .. "/.local/lib/mktg-radar/rex")
      local cmd
      if bridge and file_exists(preview) then
        cmd = { bridge, "--project", project, "--session", ctx.session_id, "--cmo", (args and args.cmo) or ctx.block_id or "",
                "--mktg", resolve_mktg(), "--theme", (args and args.theme) or state.theme }
      else
        cmd = { resolve_mktg(), "studio", "--rex", "--project", project }
      end
      layout = studio_terminal(project, cmd)
    end
    return open_layout(ctx, layout, "Marketing Radar", args and args.split)
  end,
}

rex.action{
  name = "mktg_calendar",
  title = "Marketing OS: Open Calendar",
  category = "Marketing Studio",
  description = "Open the live publishing schedule block with day grouping and media badges.",
  args = { project = "string?", date = "string?", platform = "string?", theme = "string?", split = "string?" },
  run = function(ctx, args)
    local extra = {}
    if args and args.date then extra.date = args.date end
    if args and args.platform then extra.platform = args.platform end
    return open_native_or_studio(ctx, args, "com.moiz.mktg.calendar", "Marketing Calendar", "/calendar", extra)
  end,
}

rex.action{
  name = "mktg_metrics",
  title = "Marketing OS: Open Metrics",
  category = "Marketing Studio",
  description = "Open the live Results, SEO, AEO, and Leads KPI scoreboard block.",
  args = { project = "string?", tab = "string?", range = "string?", theme = "string?", split = "string?" },
  run = function(ctx, args)
    local extra = {}
    if args and args.tab then extra.tab = args.tab end
    if args and args.range then extra.range = args.range end
    return open_native_or_studio(ctx, args, "com.moiz.mktg.metrics", "Marketing Metrics", "/results", extra)
  end,
}

rex.action{
  name = "mktg_review",
  title = "Marketing OS: Open Review & Media Queue",
  category = "Marketing Studio",
  description = "Open the focused post review and creative file-drop staging queue.",
  args = { project = "string?", post_id = "integer?", theme = "string?", split = "string?" },
  run = function(ctx, args)
    local extra = {}
    if args and args.post_id then extra.post_id = args.post_id end
    return open_native_or_studio(ctx, args, "com.moiz.mktg.review", "Review Queue", "/review", extra)
  end,
}

rex.action{
  name = "mktg_workspace",
  title = "Marketing OS: Compose Workspace",
  category = "Marketing Studio",
  description = "Compose a multi-pane Marketing OS layout (workspace, review_split, brand_files, or cmo_attach).",
  args = { op = "string?", project = "string?", agent = "string?", cmo = "string?", theme = "string?" },
  run = function(ctx, args)
    local project = resolve_project(ctx, args)
    local op = (args and args.op) or "workspace"
    local theme = (args and args.theme) or state.theme
    if not (has_plugin and compiled_plugin and rex.layout and rex.layout.split) then
      local result, err = open_studio(ctx, project, resolve_mktg(), "/", nil)
      if err then error(err, 0) end
      return result
    end
    local radar = rex.layout.block{
      flavor = "com.moiz.mktg.radar",
      label = "Marketing Radar",
      options = { project = project, session = ctx.session_id, cmo = (args and args.cmo) or ctx.block_id, theme = theme },
    }
    local layout
    local label = "Marketing OS"
    if op == "review_split" then
      label = "Marketing Review"
      local review = rex.layout.block{
        flavor = "com.moiz.mktg.review",
        label = "Review Queue",
        options = { project = project, theme = theme },
      }
      layout = rex.layout.split{ direction = "horizontal", ratio = 0.62, before = review, after = radar }
    elseif op == "brand_files" then
      label = "Brand Files"
      local brand_dir = project .. "/brand"
      local files = rex.layout.block{
        flavor = "com.superlogical.fs.browser",
        label = "Brand Files",
        options = { path = brand_dir },
      }
      layout = rex.layout.split{ direction = "horizontal", ratio = 0.58, before = files, after = radar }
    elseif op == "cmo_attach" then
      label = "CMO Workspace"
      local target = (args and args.cmo) or ctx.block_id
      if type(target) ~= "string" or target == "" then
        error("Focus an agent pane or pass cmo block ID for cmo_attach", 0)
      end
      local agent = (args and args.agent) or state.agent or "codex"
      local listener = studio_terminal(project, { resolve_mktg(), "cmo", "listen", "--follow", "--as", agent, "--rex", target })
      layout = rex.layout.split{ direction = "vertical", ratio = 0.65, before = radar, after = listener }
    else
      local calendar = rex.layout.block{
        flavor = "com.moiz.mktg.calendar",
        label = "Calendar",
        options = { project = project, theme = theme },
      }
      local metrics = rex.layout.block{
        flavor = "com.moiz.mktg.metrics",
        label = "Metrics",
        options = { project = project, theme = theme },
      }
      local right_col = rex.layout.split{ direction = "vertical", ratio = 0.52, before = calendar, after = metrics }
      layout = rex.layout.split{ direction = "horizontal", ratio = 0.45, before = radar, after = right_col }
    end
    return open_layout(ctx, layout, label, nil)
  end,
}

local function studio_action(name, title, split)
  rex.action{
    name = name,
    title = title,
    category = "Marketing Studio",
    description = "Open full-pixel Marketing Studio for the active project. Auto-falls back to text without Kitty graphics.",
    args = { project = "string?", page = "string?", split = "string?" },
    run = function(ctx, args)
      local result, err = open_studio(ctx, resolve_project(ctx, args), resolve_mktg(),
                                      args and args.page, (args and args.split) or split)
      if err then error(err, 0) end
      return result
    end,
  }
end

studio_action("mktg_studio_beside", "Marketing Studio: Open beside this pane", "right")
studio_action("mktg_studio_pane", "Marketing Studio: Open in new tab")

rex.action{
  name = "mktg_cmo_feedback",
  title = "Attach CMO Feedback Listener",
  category = "Marketing Studio",
  description = "Stream Marketing Studio feedback and approvals into the focused Rex agent pane safely.",
  args = { agent = "string?", project = "string?", block_id = "string?", split = "string?" },
  run = function(ctx, args)
    local project = resolve_project(ctx, args)
    local target = (args and args.block_id) or ctx.block_id
    if type(target) ~= "string" or target == "" then
      error("Focus an agent pane or pass block_id before attaching CMO feedback", 0)
    end
    local agent = (args and args.agent) or state.agent or "codex"
    local layout = rex.layout.block{
      flavor = "com.superlogical.terminal.shell",
      options = {
        cwd = project,
        command = { resolve_mktg(), "cmo", "listen", "--follow", "--as", agent, "--rex", target },
        shell = "none",
        login = false,
      },
    }
    return open_layout(ctx, layout, "CMO Feedback", (args and args.split) or "below")
  end,
}

local M = {
  has_plugin = has_plugin,
  compiled_plugin = compiled_plugin,
  host_owns_radar = host_owns_radar,
}

function M.configure(opts)
  if type(opts) ~= "table" then return M end
  if opts.project ~= nil then state.project = opts.project end
  if opts.mktg ~= nil then state.mktg = opts.mktg end
  if opts.opener ~= nil then state.opener = opts.opener end
  if opts.radar_bridge ~= nil then state.radar_bridge = opts.radar_bridge end
  if opts.agent ~= nil then state.agent = opts.agent end
  if opts.theme ~= nil then state.theme = opts.theme end
  -- Leave keymaps alone unless the user requests explicit bindings.
  if opts.beside_key then rex.bind(opts.beside_key, "mktg_studio_beside") end
  if opts.tab_key then rex.bind(opts.tab_key, "mktg_studio_pane") end
  if opts.radar_key then rex.bind(opts.radar_key, "mktg_studio_radar") end
  if opts.calendar_key then rex.bind(opts.calendar_key, "mktg_calendar") end
  if opts.metrics_key then rex.bind(opts.metrics_key, "mktg_metrics") end
  if opts.review_key then rex.bind(opts.review_key, "mktg_review") end
  if opts.workspace_key then rex.bind(opts.workspace_key, "mktg_workspace") end
  return M
end

M.setup = M.configure

return M
