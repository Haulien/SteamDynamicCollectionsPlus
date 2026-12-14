# Dynamic Collections Plus

A [Millennium](https://github.com/SteamClientHomebrew/Millennium) plugin that adds two options to the **Play State** section of Steam's dynamic collection filter:

- **Non-Steam**: games and shortcuts you added with "Add a Non-Steam Game". It uses the same test as Big Picture's Non-Steam tab.
- **Demo**: game demos.

They work in the desktop library and in Big Picture or on a Steam Deck, because both use the same filter editor. They also combine with the other filters as usual. For example, *Installed locally* + *Non-Steam* gives you your installed shortcuts.

## Install

1. Download `dynamic-collections-plus.star` from the [latest release](../../releases/latest).
2. Put it in `Steam\millennium\plugins\`, then restart Steam.
3. Enable **Dynamic Collections Plus** under Millennium → Plugins, then restart Steam again.

The plugin's settings page shows whether all three patches applied to your Steam build.

## Build from source

Requirements: [Bun](https://bun.sh) and Millennium 3.4 or later.

```
bun install
bun run build    # builds and installs straight into your Millennium plugins folder
bun run dev      # rebuilds on change and reloads the Steam UI
```

GitHub Actions builds `dynamic-collections-plus.star` on every push and pull request; download it from the run's artifacts. Pushing a tag that matches the version in `millennium.toml` (for example `v1.2.0`) publishes a GitHub Release with the `.star` attached.

## How it works

Steam's UI is minified JavaScript with no runtime hooks for this, so the plugin uses Millennium's source patches (`backend/patches.lua`). These rewrite Steam's code as it's served:

1. **Matching:** adds two cases (`9001` Non-Steam, `9002` Demo) to the Play State filter predicate, next to the existing Private check.
2. **Names:** makes the option-name lookup return `DCX_NonSteam` / `DCX_Demo` for those IDs.
3. **UI:** appends the two checkboxes to the Play State section of the filter editor.

Minified names are matched as wildcards. The patterns only rely on property names and strings that minifiers never rename, such as `BIsAppPrivate`, `lockedPlayStates` and `Unknown_EFilterGroup_`. They're tested against both of Steam's current bundle styles, webpack (`sp.js`) and rolldown (`ui.js`).

The frontend registers the `#FilterElement_DCX_*` localization strings. It also re-checks the patches for the settings page by reading Steam's own local UI scripts. Those are same-origin `steamloopback.host` files; the plugin makes no external network requests.

## Notes

- **Sync:** collections using these filters sync through Steam Cloud and work on any device with this plugin installed. On devices without it, they'll appear empty until it's installed. Non-Steam games are per-device, so each device shows its own.
- **Steam updates:** if Valve restructures the filter code and a pattern stops matching, Millennium skips that patch. It also reverts the file if the result wouldn't parse. The filters disappear until the patterns are updated, and Steam itself is unaffected. The settings page and the Millennium logs (`no_match`) show this.
- Selecting Non-Steam **and** Demo together matches nothing, because Play State options must all match, the same as Played + Unplayed.

## License

MIT
