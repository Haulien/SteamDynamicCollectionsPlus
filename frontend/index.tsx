import { definePlugin, DialogButton, Field, IconsModule } from 'millennium';
import { useEffect, useState } from 'react';

// ---------------------------------------------------------------------------
// Localization
// ---------------------------------------------------------------------------

// Tokens for the two filter options the backend patches add. Steam looks these
// up as "#FilterElement_<name>" (checkbox label and the tags shown at the top
// of a dynamic collection) and "#FilterElement_Tooltip_<name>" (hover tooltip).
const TOKENS: Record<string, string> = {
	FilterElement_DCX_NonSteam: 'Non-Steam',
	FilterElement_Tooltip_DCX_NonSteam: 'Non-Steam games and shortcuts you added to your library',
	FilterElement_DCX_Demo: 'Demo',
	FilterElement_Tooltip_DCX_Demo: 'Game demos',
};

type LocalizationManagerLike = {
	AddTokens?: (tokens: Record<string, string>, fallback?: Record<string, string>) => void;
	GetTokensChangedCallbackList?: () => { Register?: (cb: () => void) => unknown };
};

function getLocalizationManager(): LocalizationManagerLike | undefined {
	return (window as any).LocalizationManager;
}

function addTokens(): boolean {
	const lm = getLocalizationManager();
	if (!lm?.AddTokens) return false;
	try {
		// Also passed as fallback tokens so they survive a language reload
		// that only replaces the primary table.
		lm.AddTokens(TOKENS, TOKENS);
		return true;
	} catch (e) {
		console.error('[Dynamic Collections Plus] failed to add localization tokens', e);
		return false;
	}
}

async function installTokens() {
	for (let i = 0; i < 50 && !addTokens(); i++) {
		await new Promise((r) => setTimeout(r, 200));
	}
	// Steam clears its token table when the language changes; put ours back.
	try {
		getLocalizationManager()?.GetTokensChangedCallbackList?.()?.Register?.(() => addTokens());
	} catch (e) {
		console.warn('[Dynamic Collections Plus] could not watch for language changes', e);
	}
}

// ---------------------------------------------------------------------------
// Patch status
// ---------------------------------------------------------------------------

// Millennium doesn't tell plugins whether their patches applied, so we check
// for ourselves: each backend patch inserts a distinctive piece of code, and if
// that code is in the Steam UI scripts that actually loaded, the patch applied.
// These strings must stay in sync with backend/patches.lua.
//
// Network note: the only requests this plugin makes are the fetch() calls in
// checkPatches() below, and they are restricted to Steam's own local UI
// scripts (same origin as the Steam UI, served by the Steam client from disk,
// i.e. https://steamloopback.host/*.js). Nothing is sent anywhere, and no
// external host is ever contacted.
const PATCH_CHECKS = [
	{ id: 'match', label: 'Filter matching', marker: 'case 9001:return!!' },
	{ id: 'names', label: 'Option names', marker: '9001:"DCX_NonSteam",9002:"DCX_Demo"})[' },
	{ id: 'ui', label: 'Filter editor checkboxes', marker: '.concat([{name:"DCX_NonSteam",option:9001}' },
] as const;

type PatchId = (typeof PATCH_CHECKS)[number]['id'];
type Status =
	| { state: 'checking' }
	| { state: 'error'; message: string }
	| { state: 'done'; found: Record<PatchId, boolean>; scanned: number };

// Top-level steamui scripts only, mirroring the backend's file pattern.
function steamUiScriptUrls(): string[] {
	const urls = new Set<string>();
	const consider = (raw: string | undefined | null) => {
		if (!raw) return;
		try {
			const u = new URL(raw, location.href);
			// Same-origin only (Steam's local UI files), top-level .js files only.
			if (u.origin === location.origin && /^\/[^/]+\.js$/.test(u.pathname)) urls.add(u.origin + u.pathname);
		} catch {
			/* ignore */
		}
	};
	document.querySelectorAll('script[src]').forEach((s) => consider((s as HTMLScriptElement).src));
	performance.getEntriesByType('resource').forEach((e) => consider(e.name));
	// Biggest bundles first: that's where the library code lives (sp.js / ui.js).
	const preferred = ['sp.js', 'ui.js', 'library.js'];
	return [...urls].sort((a, b) => {
		const ia = preferred.findIndex((p) => a.endsWith('/' + p));
		const ib = preferred.findIndex((p) => b.endsWith('/' + p));
		return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
	});
}

let cachedStatus: Promise<Status> | undefined;

function checkPatches(force = false): Promise<Status> {
	if (cachedStatus && !force) return cachedStatus;
	cachedStatus = (async (): Promise<Status> => {
		const found = { match: false, names: false, ui: false } as Record<PatchId, boolean>;
		const urls = steamUiScriptUrls();
		let scanned = 0;
		for (const url of urls) {
			if (PATCH_CHECKS.every((c) => found[c.id])) break;
			try {
				const res = await fetch(url, { cache: 'force-cache' });
				if (!res.ok) continue;
				const text = await res.text();
				scanned++;
				for (const c of PATCH_CHECKS) if (!found[c.id] && text.includes(c.marker)) found[c.id] = true;
			} catch {
				/* skip unreadable script */
			}
		}
		if (scanned === 0) return { state: 'error', message: "Couldn't read Steam's UI scripts to check." };
		return { state: 'done', found, scanned };
	})();
	return cachedStatus;
}

const PatchStatus = () => {
	const [status, setStatus] = useState<Status>({ state: 'checking' });
	const [nonce, setNonce] = useState(0);

	useEffect(() => {
		let live = true;
		setStatus({ state: 'checking' });
		checkPatches(nonce > 0).then((s) => live && setStatus(s));
		return () => {
			live = false;
		};
	}, [nonce]);

	let summary: string;
	let ok = false;
	if (status.state === 'checking') summary = 'Checking…';
	else if (status.state === 'error') summary = status.message;
	else {
		const applied = PATCH_CHECKS.filter((c) => status.found[c.id]).length;
		ok = applied === PATCH_CHECKS.length;
		summary = ok
			? 'Working: all 3 patches applied'
			: applied === 0
				? 'Not working: no patches applied. A Steam update probably changed the code.'
				: `Partly working: ${applied} of 3 patches applied`;
	}
	const statusIcon =
		status.state === 'checking' ? undefined : ok ? <IconsModule.Checkmark /> : <IconsModule.ExclamationPoint />;

	return (
		<>
			<Field label="Status" description={summary} icon={statusIcon} childrenContainerWidth="min">
				<DialogButton disabled={status.state === 'checking'} onClick={() => setNonce((n) => n + 1)}>
					Re-check
				</DialogButton>
			</Field>
			{status.state === 'done' &&
				PATCH_CHECKS.map((c) => (
					<Field
						key={c.id}
						label={c.label}
						indentLevel={1}
						icon={status.found[c.id] ? <IconsModule.Checkmark /> : <IconsModule.ExclamationPoint />}
						description={status.found[c.id] ? 'Applied' : 'Not applied. Look for "no_match" in the Millennium logs.'}
					/>
				))}
		</>
	);
};

// ---------------------------------------------------------------------------
// Settings page
// ---------------------------------------------------------------------------

const SettingsContent = () => (
	<>
		<PatchStatus />
		<Field
			label="What it adds"
			description="Non-Steam and Demo checkboxes in the Play State section when you create or edit a dynamic collection (desktop library and Big Picture)."
		/>
		<Field
			label="Sync"
			description="Collections using these filters sync through Steam Cloud and work on any device with this plugin installed. On devices without it they'll appear empty until it's installed. Non-Steam games are per-device, so each device shows its own."
		/>
	</>
);

export default definePlugin(() => {
	installTokens();
	// Warm the status check in the background so the settings page opens instantly.
	setTimeout(() => checkPatches(), 15000);

	return {
		title: 'Dynamic Collections Plus',
		// Steam's own dynamic-collection (lightning bolt) icon, with a fallback.
		icon: IconsModule?.Dynamic ? <IconsModule.Dynamic /> : <IconsModule.Filter />,
		content: <SettingsContent />,
	};
});
