-- Source patches applied by Millennium to Steam's UI JavaScript as it loads.
--
-- How Steam's dynamic collection filter works:
--   * A filter spec has 9 "filter groups". Group 1 is the "Play State" section
--     (Ready to play, Installed locally, Played, Unplayed, Private).
--   * Each option is a number. A per-app predicate decides whether an app
--     matches it: `switch(option){ ... case <Private>: return
--     appStore.BIsAppPrivate(app.appid); default: return false }`.
--   * Option names come from a lookup `name(group, option)` and are localized
--     as "#FilterElement_<name>" (and "#FilterElement_Tooltip_<name>").
--
-- We add two new options to group 1, using high IDs so they never collide
-- with anything Valve adds later:
--   9001 = Non-Steam (shortcut apps, the same test Big Picture's Non-Steam tab uses)
--   9002 = Demo      (app_type == 8)
--
-- Steam ships two bundle styles (webpack "sp.js" with enums like `L.fd`, and
-- the newer rolldown "ui.js" with literal numbers like `6`). Every pattern
-- uses [\w$.]+ for minified names/enum refs so it matches both, and anchors
-- on property names and strings that minifiers never rename.
--
-- If an anchor stops matching, Millennium skips that patch (and reverts the
-- file if the result would not parse), so a Steam update can only disable the
-- plugin, never break Steam.

local NON_STEAM = "9001"
local DEMO      = "9002"

local OUR_NAMES = "({" .. NON_STEAM .. ":\"DCX_NonSteam\"," .. DEMO .. ":\"DCX_Demo\"})"

-- Top-level steamui JS only (sp.js / ui.js / library.js / chunks), not the
-- localization or vendor library folders.
local STEAMUI_JS = [=[steamui[\\/][^\\/]+\.js$]=]

return {
    -- 1) Matching logic: teach the Play State predicate the two new options.
    --    sp.js:  case L.fd:return e.tw.BIsAppPrivate(Ne.appid);default:return!1
    --    ui.js:  case 6:return m9.BIsAppPrivate(e.appid);default:return!1
    {
        file = STEAMUI_JS,
        find = [=[\.BIsAppPrivate\([\w$]+\.appid\);default:return\s*!1]=],
        transforms = {
            {
                match = [=[BIsAppPrivate\(([\w$]+)\.appid\);default:]=],
                replace = "BIsAppPrivate(\\1.appid);"
                    .. "case " .. NON_STEAM .. ":return!!\\1.BIsShortcut?.();"
                    .. "case " .. DEMO .. ":return!!\\1.BIsDemo?.();"
                    .. "default:",
            },
        },
    },

    -- 2) Names: the option-name lookup. Its first case is the Play State group,
    --    which reads from the names array; fall back to our names for 9001/9002.
    --    sp.js:  switch(Ne){case L.W6:return ze[Se];... "Unknown_EFilterGroup_"
    --    ui.js:  switch(e){case 1:return Gj[n];... `Unknown_EFilterGroup_`
    {
        file = STEAMUI_JS,
        find = [=[switch\([\w$]+\)\{case [\w$.]+:return [\w$]+\[[\w$]+\];[^{}]*?Unknown_EFilterGroup_]=],
        transforms = {
            {
                match = [=[^(switch\([\w$]+\)\{case [\w$.]+:return )([\w$]+)\[([\w$]+)\];]=],
                replace = "\\1(\\2[\\3]??" .. OUR_NAMES .. "[\\3]);",
            },
        },
    },

    -- 3) UI: append the two checkboxes to the Play State section of the filter
    --    editor (the section that takes lockedPlayStates). The same component
    --    is used by the desktop library and Big Picture / Steam Deck.
    --    sp.js:  options:this.GetFilterOptions(x.W6,[x.Sr,...]),lockedOptions:this.props.lockedPlayStates
    --    ui.js:  options:this.GetFilterOptions(1,[2,1,3,4,6]),lockedOptions:this.props.lockedPlayStates
    {
        file = STEAMUI_JS,
        find = [=[options:this\.GetFilterOptions\([\w$.]+,\[[\w$.,]+\]\),lockedOptions:this\.props\.lockedPlayStates]=],
        transforms = {
            {
                match = [=[^(options:this\.GetFilterOptions\([\w$.]+,\[[\w$.,]+\]\))]=],
                replace = "\\1.concat([{name:\"DCX_NonSteam\",option:" .. NON_STEAM
                    .. "},{name:\"DCX_Demo\",option:" .. DEMO .. "}])",
            },
        },
    },
}
