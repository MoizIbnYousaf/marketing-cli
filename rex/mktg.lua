-- Marketing Studio native Rex integration for Rex 1.0.1 and Rex 1.1+.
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

local function trim_trailing_slash(path)
  if type(path) ~= "string" then return "" end
  if #path > 1 and path:sub(-1) == "/" then
    return path:sub(1, -2)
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
  agent = "codex",
  theme = "auto",
}

local function resolve_project(ctx, args)
  local project = (args and args.project) or state.project
  if project and project ~= "" then return expand_home(project) end
  -- The server may have been started in a different project. Terminal
  -- programs need not emit OSC 7, so ask for the foreground process first.
  if ctx.block_id then
    local ok, response = pcall(rex.block.call, "com.superlogical.terminal", "process", {
      session_id = ctx.session_id, block_id = ctx.block_id,
    })
    if ok and response then
      local cwd = (response.foreground and response.foreground.cwd)
               or (response.child and response.child.cwd)
      if cwd and cwd ~= "" then return cwd end
    end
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

-- Palette actions surface a raised error. A deferred block callback has
-- already returned to its caller and must report the failure safely.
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

-- Rex 1.0.1 terminal fallback helpers (`mktg studio --rex`, shell="none", login=false).
-- A project owns one window; a second invocation focuses and navigates that window.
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

local function page_to_cli_path(page, post_id)
  if type(post_id) == "number" and post_id > 0 then
    return "/posts/" .. tostring(math.floor(post_id))
  end
  if type(page) ~= "string" or page == "" or page == "home" or page == "/" then
    return nil
  end
  if page == "search" then return "/seo" end
  if page == "answers" then return "/aeo" end
  if page:sub(1, 1) == "/" then return page end
  return "/" .. page
end

local function open_studio(ctx, project, mktg, path, split, hint, current)
  local session = ctx.session_id
  local existing, err = studio_in(session, project, hint)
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
      local result = rex.exec({ mktg, "studio", "do", "screen.open", "--as", "rex",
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

-- Isolated Lua block runtimes must never register palette actions or a second plugin.
if rex.block_type then
  return { open_studio = open_studio, focus = focus, same_studio = same_studio }
end

-- One server can register a plugin name only once. Rex 1.1 accepts a
-- duplicate with a warning and silently keeps the first owner. If the
-- active Rex config already registers plugin "com.moiz.mktg" or block
-- type "com.moiz.mktg.studio" in another file (regardless of filename),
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

local function source_registers_mktg(clean)
  local pos = 1
  while true do
    local s, e, kind = clean:find("%f[%w_]rex%s*%.%s*(plugin)%s*%(?%s*{", pos)
    local bs, be, bkind = clean:find("%f[%w_]rex%s*%.%s*(block_type)%s*%(?%s*{", pos)
    if bs and (not s or bs < s) then s, e, kind = bs, be, bkind end
    if not s then return false end
    local body, next_pos = extract_table_body(clean, e)
    if body then
      if kind == "plugin" then
        if table_has_name(body, "com.moiz.mktg") then return true end
      else
        if table_has_name(body, "com.moiz.mktg.studio")
            or table_has_name(body, "com.moiz.mktg.door")
            or table_has_name(body, "com.moiz.mktg.radar") then
          return true
        end
      end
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

local function file_registers_mktg(path, visited, depth)
  if type(path) ~= "string" or path == "" or visited[path] or depth > 4 or is_own_file(path) then
    return false
  end
  visited[path] = true
  local fp = io.open(path, "r")
  if not fp then return false end
  local source = fp:read(262144) or ""
  fp:close()
  local clean = strip_lua_comments(source)
  if source_registers_mktg(clean) then return true end
  local dir = path_dirname(path)
  for mod in clean:gmatch([=[%f[%w_]require%s*%(?%s*["']([^"']+)["']]=]) do
    if mod ~= "mktg" and mod ~= "mktg_radar" then
      local sub = resolve_module_file(mod, dir)
      if sub and file_registers_mktg(sub, visited, depth + 1) then return true end
    end
  end
  for mod in clean:gmatch([=[%f[%w_]pcall%s*%(%s*require%s*,%s*["']([^"']+)["']]=]) do
    if mod ~= "mktg" and mod ~= "mktg_radar" then
      local sub = resolve_module_file(mod, dir)
      if sub and file_registers_mktg(sub, visited, depth + 1) then return true end
    end
  end
  for raw in clean:gmatch([=[%f[%w_]dofile%s*%(?%s*["']([^"']+)["']]=]) do
    local target = expand_home(raw)
    if target and target:sub(1, 1) ~= "/" and dir then target = dir .. "/" .. target end
    if target and file_registers_mktg(target, visited, depth + 1) then return true end
  end
  return false
end

local function host_owns_plugin()
  local visited = {}
  if type(package) == "table" and type(package.loaded) == "table" then
    for mod, loaded in pairs(package.loaded) do
      if type(mod) == "string" and loaded and mod ~= "mktg" and mod ~= "mktg_radar" then
        local mod_path = resolve_module_file(mod, MODULE_DIR)
        if mod_path and file_registers_mktg(mod_path, visited, 0) then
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
      if file_registers_mktg(file, visited, 0) then return true end
      return false
    end
  end
  return false
end

local has_plugin = rex.plugin ~= nil
local plugin_owned_elsewhere = has_plugin and host_owns_plugin()
local compiled_plugin = false
if rex.plugin and not plugin_owned_elsewhere then
  local mktg_bin = resolve_mktg()
  -- Rex 1.1 external command plugins require an absolute executable path.
  if type(mktg_bin) == "string" and mktg_bin:sub(1, 1) == "/" and file_exists(mktg_bin) then
    rex.plugin{ name = "com.moiz.mktg", command = { mktg_bin, "rex-plugin" } }
    compiled_plugin = true
  elseif MODULE_DIR and file_exists(MODULE_DIR .. "/mktg_radar.lua") then
    rex.plugin{ name = "com.moiz.mktg", module = "mktg_radar" }
  end
end

-- Allow Rex Session Restore to resume native Marketing Studio terminal panes cleanly on Rex 1.0.1.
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

-- Finds an already-placed native com.moiz.mktg.studio block in this session for `project`.
local function native_studio_in(session, project)
  local ok, list = pcall(rex.session.list_blocks, { session_id = session })
  if not ok or not list then return nil end
  local target = trim_trailing_slash(project)
  for _, row in ipairs(list.blocks or {}) do
    local is_studio = row.creator_name == "com.moiz.mktg"
      and (row.flavor == nil or row.flavor == "studio" or row.flavor == "com.moiz.mktg.studio")
    if row.placement == "placed" and is_studio then
      local call_ok, st = pcall(rex.block.call, "com.moiz.mktg", "status", {
        session_id = session,
        block_id = row.block_id,
      })
      if call_ok and type(st) == "table" and trim_trailing_slash(st.project) == target then
        return row.block_id
      end
    end
  end
  return nil
end

local function open_studio_block(ctx, args, page, label, default_split)
  local project = resolve_project(ctx, args)
  local target_page = (args and args.page) or page
  local target_post = args and args.post
  local split = (args and args.split) or default_split

  if not rex.plugin or not compiled_plugin then
    local cli_path = page_to_cli_path(target_page, target_post)
    local result, err = open_studio(ctx, project, resolve_mktg(), cli_path, split)
    if err then error(err, 0) end
    return result
  end

  local existing = native_studio_in(ctx.session_id, project)
  if existing then
    focus(ctx.session_id, existing)
    local nav = { session_id = ctx.session_id, block_id = existing }
    local should_nav = false
    if target_page and target_page ~= "" then
      nav.page = target_page
      should_nav = true
    end
    if target_post then
      nav.post = target_post
      should_nav = true
    end
    if args and args.sidebar ~= nil then
      nav.sidebar = args.sidebar
      should_nav = true
    end
    if should_nav then
      pcall(rex.block.call, "com.moiz.mktg", "navigate", nav)
    end
    return { block_ids = { existing }, reused = true }
  end

  local opts = {
    project = project,
    theme = (args and args.theme) or state.theme,
  }
  if target_page and target_page ~= "" then opts.page = target_page end
  if target_post then opts.post = target_post end
  if args and args.sidebar ~= nil then opts.sidebar = args.sidebar end

  local layout = rex.layout.block{
    flavor = "com.moiz.mktg.studio",
    label = label or "Marketing Studio",
    options = opts,
  }
  return open_layout(ctx, layout, label or "Marketing Studio", split)
end

-- Unified Full-Pixel Marketing Studio Command Palette Actions

rex.action{
  name = "mktg_studio",
  title = "Marketing Studio",
  category = "Marketing Studio",
  description = "Open full-pixel Retina Marketing Studio as a native Rex 1.1 block (with Rex 1.0.1 fallback).",
  args = { project = "string?", page = "string?", post = "integer?", theme = "string?", sidebar = "boolean?", split = "string?" },
  run = function(ctx, args)
    return open_studio_block(ctx, args, nil, "Marketing Studio", nil)
  end,
}

local function register_page_action(name, title, page, description)
  rex.action{
    name = name,
    title = title,
    category = "Marketing Studio",
    description = description,
    args = { project = "string?", post = "integer?", theme = "string?", sidebar = "boolean?", split = "string?" },
    run = function(ctx, args)
      return open_studio_block(ctx, args, page, title, nil)
    end,
  }
end

register_page_action("mktg_studio_review", "Marketing Studio: Review", "review", "Open full-pixel Marketing Studio on Review Stage with 100x video playback.")
register_page_action("mktg_studio_calendar", "Marketing Studio: Calendar", "calendar", "Open full-pixel Marketing Studio on Publishing Calendar.")
register_page_action("mktg_studio_results", "Marketing Studio: Command Center", "results", "Open full-pixel Marketing Studio on Command Center metrics.")
register_page_action("mktg_studio_leads", "Marketing Studio: Leads", "leads", "Open full-pixel Marketing Studio on Leads pipeline.")
register_page_action("mktg_studio_made", "Marketing Studio: Made for you", "made", "Open full-pixel Marketing Studio on Made for you creatives.")
register_page_action("mktg_studio_brand", "Marketing Studio: Brand", "brand", "Open full-pixel Marketing Studio on Brand voice and identity.")
register_page_action("mktg_studio_accounts", "Marketing Studio: Accounts", "accounts", "Open full-pixel Marketing Studio on Connected Accounts.")

rex.action{
  name = "mktg_studio_beside",
  title = "Marketing Studio: Open beside this pane",
  category = "Marketing Studio",
  description = "Open full-pixel Marketing Studio beside the active pane.",
  args = { project = "string?", page = "string?", post = "integer?", theme = "string?", sidebar = "boolean?", split = "string?" },
  run = function(ctx, args)
    return open_studio_block(ctx, args, nil, "Marketing Studio", "right")
  end,
}

rex.action{
  name = "mktg_studio_pane",
  title = "Marketing Studio: Open in new tab",
  category = "Marketing Studio",
  description = "Open full-pixel Marketing Studio in a new tab.",
  args = { project = "string?", page = "string?", post = "integer?", theme = "string?", sidebar = "boolean?", split = "string?" },
  run = function(ctx, args)
    return open_studio_block(ctx, args, nil, "Marketing Studio", nil)
  end,
}

rex.action{
  name = "mktg_workspace",
  title = "Marketing Studio: Compose Workspace",
  category = "Marketing Studio",
  description = "Compose a full-pixel Marketing Studio layout with Brand Files or CMO feedback splits.",
  args = { op = "string?", project = "string?", agent = "string?", cmo = "string?", theme = "string?" },
  run = function(ctx, args)
    local project = resolve_project(ctx, args)
    local op = (args and args.op) or "workspace"
    local theme = (args and args.theme) or state.theme

    if not (rex.plugin and compiled_plugin and rex.layout and rex.layout.split) then
      local result, err = open_studio(ctx, project, resolve_mktg(), nil, nil)
      if err then error(err, 0) end
      return result
    end

    local function studio_pane(page, label)
      return rex.layout.block{
        flavor = "com.moiz.mktg.studio",
        label = label or "Marketing Studio",
        options = { project = project, page = page, theme = theme },
      }
    end

    local layout
    local label = "Marketing Studio Workspace"
    if op == "brand_files" then
      label = "Marketing Studio: Brand"
      local files = rex.layout.block{
        flavor = "com.superlogical.fs.browser",
        label = "Brand Files",
        options = { path = project .. "/brand" },
      }
      layout = rex.layout.split{
        direction = "horizontal",
        ratio = 0.28,
        before = files,
        after = studio_pane("brand", "Marketing Studio: Brand"),
      }
    elseif op == "cmo_attach" then
      label = "Marketing Studio: CMO"
      local target = (args and args.cmo) or ctx.block_id
      if type(target) ~= "string" or target == "" then
        error("Focus an agent pane or pass cmo block ID for cmo_attach", 0)
      end
      local agent = (args and args.agent) or state.agent or "codex"
      local listener = studio_terminal(project, { resolve_mktg(), "cmo", "listen", "--follow", "--as", agent, "--rex", target })
      layout = rex.layout.split{
        direction = "vertical",
        ratio = 0.72,
        before = studio_pane("home", "Marketing Studio"),
        after = listener,
      }
    elseif op == "review_split" then
      label = "Marketing Studio: Review"
      local files = rex.layout.block{
        flavor = "com.superlogical.fs.browser",
        label = "Creatives",
        options = { path = project .. "/made" },
      }
      layout = rex.layout.split{
        direction = "horizontal",
        ratio = 0.72,
        before = studio_pane("review", "Marketing Studio: Review"),
        after = files,
      }
    else
      local files = rex.layout.block{
        flavor = "com.superlogical.fs.browser",
        label = "Brand Files",
        options = { path = project .. "/brand" },
      }
      layout = rex.layout.split{
        direction = "horizontal",
        ratio = 0.74,
        before = studio_pane("home", "Marketing Studio"),
        after = files,
      }
    end
    return open_layout(ctx, layout, label, nil)
  end,
}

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
  host_owns_plugin = plugin_owned_elsewhere,
}

function M.configure(opts)
  if type(opts) ~= "table" then return M end
  if opts.project ~= nil then state.project = opts.project end
  if opts.mktg ~= nil then state.mktg = opts.mktg end
  if opts.agent ~= nil then state.agent = opts.agent end
  if opts.theme ~= nil then state.theme = opts.theme end
  -- Leave keymaps alone unless the user requests explicit bindings.
  if opts.studio_key then rex.bind(opts.studio_key, "mktg_studio") end
  if opts.beside_key then rex.bind(opts.beside_key, "mktg_studio_beside") end
  if opts.tab_key then rex.bind(opts.tab_key, "mktg_studio_pane") end
  if opts.review_key then rex.bind(opts.review_key, "mktg_studio_review") end
  if opts.calendar_key then rex.bind(opts.calendar_key, "mktg_studio_calendar") end
  if opts.results_key then rex.bind(opts.results_key, "mktg_studio_results") end
  if opts.leads_key then rex.bind(opts.leads_key, "mktg_studio_leads") end
  if opts.made_key then rex.bind(opts.made_key, "mktg_studio_made") end
  if opts.brand_key then rex.bind(opts.brand_key, "mktg_studio_brand") end
  if opts.accounts_key then rex.bind(opts.accounts_key, "mktg_studio_accounts") end
  if opts.workspace_key then rex.bind(opts.workspace_key, "mktg_workspace") end
  return M
end

M.setup = M.configure

return M
