-- A companion to the full-pixel Blood window. Only reads Studio snapshots.
-- Open views with screen.open. Every decision stays on the Studio side.
local width, fit, wrap = rex.text.width, rex.text.truncate, rex.text.wrap
local home = os.getenv("HOME") or ""
local source = debug.getinfo(1, "S").source or ""
local directory = source:match("^@?(/.*)/[^/]+$")
if directory then package.path = directory .. "/?.lua;" .. package.path end
local navigation = require("mktg")

-- Order here is also keyboard reading order.
local entries = {
  { id = "studio",    key = "S", label = "Home",           path = "/" },
  { id = "review",    key = "V", label = "Review Stage",   path = "/review" },
  { id = "calendar",  key = "C", label = "Calendar",       path = "/calendar" },
  { id = "results",   key = "D", label = "Command Center", path = "/results" },
  { id = "leads",     key = "E", label = "Leads",          path = "/leads" },
  { id = "made",      key = "M", label = "Made for you",   path = "/made" },
  { id = "brand",     key = "B", label = "Brand",          path = "/brand" },
  { id = "accounts",  key = "A", label = "Accounts",       path = "/accounts" },
  { id = "cmo",       key = "O", label = "Your CMO" },
  { id = "x",         key = "X", label = "Open X" },
  { id = "instagram", key = "I", label = "Instagram" },
  { id = "youtube",   key = "Y", label = "YouTube" },
  { id = "linkedin",  key = "L", label = "LinkedIn" },
}
local aliases = { home = "studio", dashboard = "results", command_center = "results", agent = "cmo" }
local function index_of(id)
  for i, entry in ipairs(entries) do
    if entry.id == (aliases[id] or id) then return i end
  end
end

local function text(value, fallback)
  if type(value) ~= "string" then return fallback or "" end
  local cleaned = value:gsub("[%c]+", " "):gsub("  +", " "):gsub("^ ", ""):gsub(" $", "")
  return cleaned ~= "" and cleaned or fallback or ""
end

local function find_bin(value, variable, name)
  if type(value) == "string" and value ~= "" then return value end
  local env = os.getenv(variable)
  if env and env ~= "" then return env end
  local bins = {home .. "/.local/bin", "/opt/homebrew/bin", "/usr/local/bin"}
  if name == "mktg-radar-open" and directory then table.insert(bins, 1, directory) end
  for _, dir in ipairs(bins) do
    local path = dir .. "/" .. name
    local file = io.open(path, "rb")
    if file then file:close(); return path end
  end
  return name
end

local function execute(self, argv, timeout)
  return rex.exec(argv, { cwd = self.cache.project, timeout = timeout or 5,
    env = { PATH = rex.exec.login_path() }, stderr = false })
end

local function read(self, ...)
  local command = {self.cache.bin, ...}
  command[#command + 1] = "--json"
  local result = execute(self, command)
  if not result or not result.ok or #result.stdout > 4000000 then return nil end
  local ok, data = pcall(rex.json.decode, result.stdout)
  if ok and type(data) == "table" then return data end
end

local function routes(self)
  local summary = read(self, "accounts", "ways", "x", "instagram", "youtube", "linkedin")
  local labels = {}
  for _, way in ipairs(summary and summary.ways or {}) do
    local where, road = way.place, way.road
    if road == "direct" then
      labels[where] = where == "youtube" and "Direct video upload" or "Direct"
    elseif road == "window" then
      labels[where] = "Finish in browser"
    elseif road == "by-hand" then
      labels[where] = where == "youtube" and "Manual video handoff"
        or (where == "instagram" and "Manual media handoff" or "Manual handoff")
    elseif where then
      labels[where] = text(road, "Check Accounts")
    end
  end
  return labels
end

local labels = { x="X", instagram="Instagram", youtube="YouTube", linkedin="LinkedIn",
  facebook="Facebook", bluesky="Bluesky", tiktok="TikTok", threads="Threads", pinterest="Pinterest",
  reddit="Reddit", telegram="Telegram", mastodon="Mastodon", discord="Discord", slack="Slack" }
local function titled(name)
  return (name:gsub("^%l", string.upper))
end

local function when(due)
  local y, m, d, h, mins = text(due):match("^(%d%d%d%d)%-(%d%d)%-(%d%d)T(%d%d):(%d%d)")
  if not y then return "No time set" end
  local months = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"}
  return (months[tonumber(m)] or m) .. " " .. tonumber(d) .. "  ·  " .. h .. ":" .. mins .. " UTC"
end

local function snapshot(self, all)
  local old = self.cache.view or {}
  local name = self.cache.project:gsub("/+$", ""):match("([^/]+)$")
  local v = {name = text(name, "Marketing Studio"), live = false, mode = "offline",
    state = "offline", channels = old.channels or {}, queue = {}, scheduled = 0}
  local info = read(self, "studio", "read", "home")
  if not info or not info.project then return v end
  local posts = read(self, "studio", "read", "posts")
  if not posts then return v end
  v.live, v.name = true, text(info.project, v.name)
  local cmo = info.cmo or {}
  v.agent, v.mode = text(cmo.agent, "Unassigned"), text(cmo.state, "idle")
  v.doing = text(cmo.doing)
  v.task = text(((info.today or {})[1] or {}).ask, "Nothing needs a decision.")
  for _, row in ipairs(posts) do
    if row.status == "needs_you" then
      local version = (row.versions or {})[1] or {}
      v.queue[#v.queue + 1] = {id = row.id, title = text(row.title, "Untitled post"),
        platform = labels[version.platform] or titled(text(version.platform)), words = text(version.text), due = text(row.dueAt)}
    elseif row.status == "scheduled" then
      v.scheduled = v.scheduled + 1
      local due = text(row.dueAt)
      if due ~= "" and (not v.next or due < v.next.due) then
        v.next = {title = text(row.title, "Untitled post"), due = due}
      end
    end
  end
  v.count = #v.queue
  v.state = v.count > 0 and "blocked" or (v.mode == "working" and "working" or "idle")
  v.brand = old.brand
  if all or not old.live then
    local setup = read(self, "studio", "read", "setup") or {}
    v.brand = nil
    if setup.step == "is-this-you" then
      v.brand = {description = text((setup.brand or {}).oneLine),
        draft = text((setup.firstPost or {}).text), goal = text((setup.goal or {}).metric)}
    end
    v.channels = routes(self)
  end
  return v
end

local function reload(self, all)
  self.cache.view = snapshot(self, all)
  self:redraw()
end

local function select_entry(self, i)
  self.state.cursor = 1 + ((i - 1) % #entries)
  self.cache.hover, self.cache.note = nil, nil
  self:redraw()
end

local function visit_page(self, session, preview)
  local entry = entries[index_of(preview.target)]
  local function current()
    return not self.cache.closing and self.cache.preview == preview
  end
  local ctx = {session_id = session, block_id = self.id}
  local result, err = navigation.open_studio(ctx, self.cache.project, self.cache.bin,
                                             entry.path, "right", self.cache.studio, current)
  if not current() then return end
  local block = result and result.block_ids and result.block_ids[1]
  if block then
    self.cache.studio = block
    preview.state = "opened"
    -- Reusing Studio need not change its status. Recover an offline card
    -- even when the server has no new counts to announce.
    if result.reused and not self.cache.view.live then
      local view = snapshot(self, true)
      if current() and not self.cache.view.live then self.cache.view = view end
    end
  else
    preview.state = "failed"
    preview.note = err or ("Could not open " .. entry.label .. ".")
    if entries[self.state.cursor] == entry then self.cache.note = preview.note end
  end
  self:redraw()
end

local function open_page(self, session, entry)
  self.cache.preview = {target = entry.id, state = "opening"}
  if self.cache.navigating then return end
  self.cache.navigating = true
  -- A block-bound callback holds up status and persistence on preview.4.
  -- A plugin callback lets both proceed while a Rex call is outstanding.
  -- Keep one active request and only the latest destination that replaced it.
  rex.after(0, function()
    while not self.cache.closing and self.cache.preview and self.cache.preview.state == "opening" do
      visit_page(self, session, self.cache.preview)
    end
    self.cache.navigating = nil
  end)
end

local function open_entry(self, i)
  local entry = entries[i]
  if not entry or self.cache.closing then return false end
  self.cache.hover, self.cache.preview = nil, nil
  local o = self.options or {}
  local session = o.session or self.cache.session
  local ok, note = false, nil
  if entry.id == "cmo" and not o.bridge then
    ok = session and o.cmo and navigation.focus(session, o.cmo) or false
    if not ok then note = "Open the radar from the CMO pane." end
  elseif entry.path and not o.bridge and session then
    open_page(self, session, entry)
    ok = true
  else
    -- Browser destinations are fixed identifiers, never URLs from a post.
    local result = execute(self, {self.cache.opener, entry.id, o.anchor or self.id or "",
      session or "", o.browser or "", self.cache.bin, o.bridge and "mirror" or "", o.cmo or ""}, 16)
    ok = result and result.ok or false
    if not ok then note = "Could not open " .. entry.label .. "." end
  end
  self.state.cursor = i
  self.cache.note = note
  self:redraw()
  return ok
end

local function status(self)
  local v = self.cache.view
  return {project = v.name, online = v.live, pending = v.count, state = v.state,
    cmo = v.agent, cmo_state = v.mode, selected = entries[self.state.cursor].id,
    scheduled = v.scheduled, next_due = v.next and v.next.due, theme = self.state.theme,
    expanded = self.state.expanded, note = self.cache.note, preview = self.cache.preview}
end

-- The callbacks carry the event itself, including the source pane. Do not
-- follow a different session or let other programs change a project's counts.
local function changed(self, event)
  local o = self.options or {}
  if o.bridge or (o.session and o.session ~= event.session_id) then return end
  self.cache.session = event.session_id or self.cache.session
  local source = event.block_id
  if not source then
    if self.cache.view and not self.cache.view.live then reload(self, true) end
    return
  end
  if source == self.id then return end
  if source == self.cache.studio or source == o.cmo then
    reload(self, false)
  elseif event.record and event.record.app == "mktg"
      and navigation.same_studio(self.cache.session, source, self.cache.project) then
    self.cache.studio = source
    reload(self, false)
  end
end

-- Studio Look values from blood/app/look.blood. Unlike the canvas, Rex
-- measures in cells. Keep type readable with weight, insets and space.
local night = {
  sheet="#111214", paper="#18191C", over="#1C1D21", soft="#212226", active="#27292E",
  ink="#F3F4F6", body="#C6C9D0", muted="#999DA6", line="#3D4047", tag="#9DB7EA",
  go="#E2FF2E", good="#6CC08C", bad="#FF8F85", on_go="#0C0E12",
}
local day = {
  sheet="#FFFFFF", paper="#F4F5F7", over="#EEF0F3", soft="#EEF0F3", active="#E6E8EC",
  ink="#0C0E12", body="#3D424D", muted="#5E6470", line="#CFD3DA", tag="#4A6BA8",
  go="#2F7A4B", good="#2F7A4B", bad="#B3261E", on_go="#FFFFFF",
}

local function cut(s, n)
  if n < 1 then return "" end
  if width(s) <= n then return s end
  return n > 1 and fit(s, n - 1) .. "…" or "…"
end

local function draw(self, frame)
  local w, h = frame.width, frame.height
  local v = self.cache.view
  local p = self.state.theme == "day" and day or night
  local accent = ({blocked=p.go, working=p.tag, idle=p.good, offline=p.bad})[v.state]
  local state = ({blocked="Needs you", working="Working", idle="All clear", offline="Offline"})[v.state]
  local boxes, styles = {}, {}
  self.cache.boxes = boxes
  local function style(fg, bg, bold)
    fg, bg = fg or p.ink, bg or p.sheet
    local key = fg .. bg .. (bold and "!" or "")
    if not styles[key] then styles[key] = rex.tui.style{fg=fg, bg=bg, bold=bold or false} end
    return styles[key]
  end
  frame:fill(style())
  local function put(x, y, space, words, fg, bg, bold)
    space = math.min(w - x + 1, space)
    if x < 1 or y < 1 or y > h or space < 1 then return end
    frame:print(x, y, (style(fg, bg, bold)(cut(words, space))))
  end
  local function at_right(last, y, max, words, fg, bg, bold)
    local clipped = cut(words, max)
    put(last - width(clipped) + 1, y, max, clipped, fg, bg, bold)
  end
  local function fill(x, y, n, color)
    put(x, y, n, string.rep(" ", math.max(0, n)), color, color)
  end
  local function hit(x, y, n, rows, target)
    if x < 1 or y < 1 or n <= 0 or y + rows - 1 > h then return end
    boxes[#boxes+1] = {x=x, y=y, last=x+n-1, bottom=y+rows-1, target=target}
  end
  local function card(x, y, n, rows, bg)
    put(x, y, n, "▗" .. string.rep("▄", n-2) .. "▖", bg)
    for j = 1, rows-2 do fill(x, y+j, n, bg) end
    put(x, y+rows-1, n, "▝" .. string.rep("▀", n-2) .. "▘", bg)
  end
  local function paragraph(x, y, n, lines, words, fg, bg)
    if words == "" or lines <= 0 then return 0 end
    local parts = wrap(words, math.max(1,n))
    for i = 1, math.min(lines, #parts) do
      local s = parts[i]
      if i == lines and i < #parts then s = fit(s, n-1) .. "…" end
      put(x, y+i-1, n, s, fg, bg)
    end
    return math.min(lines, #parts)
  end

  local pad = w >= 46 and 3 or (w >= 23 and 2 or 1)
  local n = math.min(92, w - 2*pad)
  local left = math.floor((w-n)/2)+1
  local last = left+n-1
  local top = h >= 28 and 2 or 1
  local label = " ● " .. state .. " "
  if width(v.name) + width(label) + 1 > n then
    label = "● " .. (v.count and v.count > 0 and tostring(v.count) or state)
  end
  local show_pill = n >= 22 and n >= width(label)+14
  put(left, top, n - (show_pill and width(label)+1 or 0), v.name, p.ink, p.sheet, true)
  if show_pill then
    at_right(last, top, n, label, accent, p.soft, true)
    hit(last-width(label)+1, top, width(label), 1, 2)
  end
  local count = v.count
  local headline = not v.live and "Open Studio to reconnect" or
    (count == 0 and "All caught up" or (count == 1 and "1 post needs you" or count .. " posts need you"))
  if n < 18 or h < 7 then
    put(left, top+1, n, headline, accent)
    put(left, top+3, n, "S Home  V Review", p.body)
    hit(left, top+3, 7, 1, 1)
    hit(left+8, top+3, n-8, 1, 2)
    return
  end
  local wide = n >= 64 and h >= 15
  local side = wide and math.max(32, math.floor(n*.44)) or n
  local main = wide and n-side-4 or n
  local rail = wide and last-side+1 or left
  local foot = h >= 28 and h-1 or h
  local bottom = foot - (h >= 22 and 2 or 1)
  local y = top + 1
  if h >= 20 then
    if v.live then
      local who = titled(v.agent) .. "  ·  " .. titled(v.mode)
      put(left, y, n, who, p.muted)
      hit(left, y, math.min(n,width(who)), 1, 9)
    else
      put(left, y, n, "Cannot reach Studio", p.muted)
    end
    y = y+2
  end
  local start = y
  local details = self.state.expanded and v.live
  local roomy = h >= 31 or wide
  if roomy or (details and h >= 21) then
    local bg = self.cache.hover == 2 and p.active or p.paper
    card(left, y, main, 7, bg)
    local inner = main-4
    put(left+2, y+1, inner, "Review queue", p.muted, bg, true)
    put(left+2, y+2, inner, headline, p.ink, bg, true)
    if v.live then
      local total = count + v.scheduled
      local done = total > 0 and math.floor(inner*count/total+.5) or 0
      put(left+2, y+3, inner, string.rep("━",inner), p.line, bg)
      if done > 0 then put(left+2, y+3, done, string.rep("━",done), accent, bg) end
      put(left+2, y+4, inner, count .. " to review", accent, bg)
      at_right(left+main-3, y+4, inner-12, v.scheduled .. " scheduled", p.body, bg)
      put(left+2, y+5, inner, v.next and ("Next  " .. when(v.next.due)) or "Nothing scheduled", p.muted, bg)
    else
      paragraph(left+2, y+4, inner, 2, "Press S to open this project, then R to refresh.", p.body, bg)
    end
    if v.next then hit(left, y+5, main, 1, 3) end
    hit(left, y, main, 7, 2)
    y = y+8
  else
    put(left, y, main, headline, accent, p.sheet, true)
    hit(left, y, main, 1, 2)
    y = y+1
    if h >= 13 and v.next and not details then
      put(left, y, main, "Next  " .. when(v.next.due), p.muted)
      hit(left, y, main, 1, 3)
      y = y+1
    end
    if h >= 12 then y = y+1 end
  end

  local function preview(limit)
    local brand, first = v.brand, v.queue[1]
    local room = limit-y+1
    if room < 3 or not v.live then return end
    local label = brand and "Brand review" or (first and "Up for review" or "Next up")
    local title = brand and brand.description or (first and first.title or v.task)
    local words = brand and brand.draft or (first and first.words or "")
    local target = brand and 7 or (first and 2 or 1)
    local bg = self.cache.hover == target and p.active or p.paper
    local start = y
    put(left, y, main, label, p.muted, p.sheet, true)
    if first and not brand and first.platform ~= "" and main > 26 then
      at_right(left+main-1, y, main-16, first.platform, p.tag)
    end
    y = y+1
    y = y+paragraph(left, y, main, math.min(3,room-1), title, p.ink)
    if words ~= "" and y+3 <= limit then
      local lines = math.min(8, limit-y-1, #wrap(words, main-4))
      card(left, y, main, lines+2, bg)
      paragraph(left+2, y+1, main-4, lines, words, p.body, bg)
      y = y+lines+2
    end
    hit(left, start, main, y-start, target)
    if brand and brand.goal ~= "" and y+2 <= limit then
      y = y+paragraph(left, y, main, 2, "Goal  " .. brand.goal, p.tag)
    end
    y = y+1
  end

  if details and v.live then
    for _, post in ipairs(v.queue) do
      if y+1 > bottom then break end
      put(left, y, main, post.title, p.ink, p.sheet, true)
      put(left, y+1, main, when(post.due), p.muted)
      hit(left, y, main, 2, 2)
      y = y+3
    end
    if not wide and bottom-y < 4 then y = bottom+1 end
  elseif wide or h >= 38 then
    preview(wide and bottom or bottom-18)
  end
  local spare = wide and bottom or bottom-18
  if v.next and y+2 <= spare then
    put(left, y, main, "Next scheduled", p.muted, p.sheet, true)
    local lines = paragraph(left, y+1, main, 2, v.next.title, p.ink)
    hit(left, y, main, lines+1, 3)
    y = y+lines+2
  end
  if v.live and y+2 <= spare then
    put(left, y, main, "CMO  ·  " .. titled(v.agent), p.tag, p.sheet, true)
    local lines = paragraph(left, y+1, main, 2, text(v.doing, v.task), p.body)
    hit(left, y, main, lines+1, 9)
    y = y+lines+2
  end

  y = wide and start or y
  local available = bottom-y+1
  local skip = available >= #entries+4 and 4 or 0
  local stride = available >= 2*#entries+skip and 2 or 1
  local visible = math.max(0, math.min(#entries, math.floor((available-skip)/stride)))
  local first = math.max(1, math.min(#entries-visible+1, self.state.cursor-visible+1))
  if skip > 0 then
    put(rail, y, side, "Studio", p.muted, p.sheet, true)
    y = y+1
  end
  for i = first, first+visible-1 do
    local entry = entries[i]
    if i == 10 and skip > 0 then
      put(rail, y+1, side, "Publishing routes", p.muted, p.sheet, true)
      y = y+2
    end
    local chosen, hovered = self.state.cursor == i, self.cache.hover == i
    local bg = hovered and p.active or (chosen and p.soft or p.sheet)
    local ink = (chosen or hovered) and p.ink or p.body
    fill(rail, y, side, bg)
    put(rail, y, 3, " " .. entry.key .. " ", chosen and p.on_go or p.muted, chosen and p.go or bg, true)
    local more = i == 9 and v.agent and titled(v.agent) or v.channels[entry.id]
    if i == 9 and h < 20 and v.mode then more = titled(v.mode) end
    if i == 2 and count and count > 0 then more = tostring(count) end
    if i == 3 and v.scheduled > 0 then more = tostring(v.scheduled) end
    if more and width(more)+width(entry.label)+7 > side then
      more = ({["Manual video handoff"]="Manual video", ["Manual media handoff"]="Manual media",
               ["Direct video upload"]="Direct video", ["Finish in browser"]="Browser",
               ["Manual handoff"]="Manual"})[more]
    end
    if more and width(more)+width(entry.label)+7 > side then more = nil end
    put(rail+4, y, side-5-(more and width(more)+1 or 0), entry.label, ink, bg, chosen or hovered)
    if more then
      at_right(rail+side-2, y, side-5, more, i == 2 and p.go or p.muted, bg, i == 2)
    elseif chosen or hovered then
      put(rail+side-2, y, 1, "›", p.go, bg, true)
    end
    hit(rail, y, side, stride, i)
    y = y+stride
  end

  if self.cache.note and self.cache.preview and self.cache.preview.state == "failed" and n >= 24 then
    -- Only page navigation can be retried here. Never repeat a CMO action.
    local retry = n >= 26 and " ↵ Retry " or " Retry "
    local size = width(retry)
    local room = n - size - 1
    local note = width(self.cache.note) <= room and self.cache.note or "View unavailable"
    put(left, foot, room, note, p.bad)
    put(last-size+1, foot, size, retry, p.ink, self.cache.hover == "open" and p.active or p.soft, true)
    hit(last-size+1, foot, size, 1, "open")
  elseif self.cache.note then
    put(left, foot, n, self.cache.note, p.bad)
  else
    local x = left
    local function hint(s, target)
      local size = width(s)
      if x+size-1 > last then return end
      put(x, foot, size, s, p.muted)
      hit(x, foot, size, 1, target)
      x = x+size+2
    end
    hint("↵ Open", "open")
    hint(details and "Z Back" or "Z Queue", "zoom")
    hint(n < 28 and "R" or "R Refresh", "reload")
    hint(n < 40 and "T" or "T Theme", "theme")
    hint(n < 48 and "Q" or "Q Close", "quit")
    if x+12 <= last then hint("J/K Navigate", "next") end
  end
end

local function previous(self) select_entry(self, self.state.cursor-1) end
local function following(self) select_entry(self, self.state.cursor+1) end
local function top(self) select_entry(self, 1) end
local function chosen(self) open_entry(self, self.state.cursor) end
local function refresh(self)
  self.cache.note = nil
  reload(self, true)
  return status(self)
end
local function toggle(self)
  self.state.expanded = not self.state.expanded
  self.cache.hover, self.cache.note = nil, nil
  self:redraw()
end
local function theme(self)
  self.state.theme = self.state.theme == "day" and "night" or "day"
  self.cache.hover = nil
  self:redraw()
end
local function quit(self)
  -- Let Rex acknowledge the key before removing its target. Closing during
  -- client.key can turn a successful quit into a spurious block-not-found.
  if self.cache.closing then return end
  self.cache.closing = true
  rex.after(0.02, function() self:close() end)
end
local shortcuts = {open=chosen, next=following, zoom=toggle, reload=refresh, theme=theme, quit=quit}
-- A key belongs to a method with a title. Since Rex 1.1.0-preview.5 that is the only way to set one, and
-- a block type with a keys table is refused. Preview.4 reads both.
local function action(title, keys, run) return {title = title, keys = keys, run = run} end

local function mouse(self, event)
  local target
  for _, box in ipairs(self.cache.boxes or {}) do
    if event.x >= box.x and event.x <= box.last and event.y >= box.y and event.y <= box.bottom then
      target = box.target
      break
    end
  end
  if event.kind == "move" then
    if self.cache.hover ~= target then self.cache.hover = target; self:redraw() end
  elseif event.kind == "press" and event.button == "left" and target then
    if shortcuts[target] then shortcuts[target](self)
    else open_entry(self, target) end
  end
end

local radar = {
  name = "com.moiz.mktg.radar",
  title = "Marketing Studio",
  create = function(self)
    local o = self.options or {}
    self.cache.project = o.project or os.getenv("MKTG_PROJECT_ROOT") or os.getenv("PWD") or home
    self.cache.bin = find_bin(o.mktg, "MKTG_BIN", "mktg")
    self.cache.opener = find_bin(o.opener, "MKTG_REX_OPENER", "mktg-radar-open")
    self.cache.studio, self.cache.session = o.studio, o.session
    self.state.cursor = entries[self.state.cursor] and self.state.cursor or 1
    self.state.theme = self.state.theme or ((o.theme == "day" or o.theme == "light") and "day" or "night")
    self.state.expanded = self.state.expanded or false
    self:set_title("Marketing Studio")
    reload(self, true)
  end,
  methods = {
    status = status,
    refresh = action("Refresh", "r", refresh),
    focus = {
      args = {target = "string?"},
      run = function(self, args)
        local i = index_of(args and args.target)
        if i then select_entry(self, i) end
        return status(self)
      end,
    },
    open_preview = {
      args = {target = "string?"},
      run = function(self, args)
        local target = (args and args.target) or "studio"
        local i = index_of(target)
        return {opened = i ~= nil and open_entry(self, i) or false, target = target}
      end,
    },
    previous = action("Previous", {"up", "left", "k", "h"}, previous),
    next = action("Next", {"down", "right", "j", "tab"}, following),
    first = action("First", "g", top),
    open = action("Open", "enter", chosen),
    queue = action("Show the queue", "z", toggle),
    theme = action("Change the theme", "t", theme),
    close = action("Close", "q", quit),
  },
  on = {
    mouse = mouse,
    ["terminal.program_status_changed"] = changed,
    ["terminal.program_status_removed"] = changed,
    ["terminal.title_changed"] = changed,
    session_view_changed = changed,
  },
  draw = draw,
}
for i, entry in ipairs(entries) do
  local title = entry.label:find("^Open ") and entry.label or "Open " .. entry.label
  radar.methods["open_" .. entry.id] = action(title, entry.key:lower(), function(self) open_entry(self, i) end)
end
rex.block_type(radar)
