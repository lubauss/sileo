import {
	type CSSProperties,
	type MouseEventHandler,
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	AUTO_COLLAPSE_DELAY,
	AUTO_EXPAND_DELAY,
	DEFAULT_TOAST_DURATION,
	DEFAULT_TOAST_LIMIT,
	EXIT_DURATION,
} from "./constants";
import { Sileo } from "./sileo";
import type { SileoOptions, SileoPosition, SileoState } from "./types";

const pillAlign = (pos: SileoPosition) =>
	pos.includes("right") ? "right" : pos.includes("center") ? "center" : "left";
const expandDir = (pos: SileoPosition) =>
	pos.startsWith("top") ? ("bottom" as const) : ("top" as const);

/* ---------------------------------- Types --------------------------------- */

interface InternalSileoOptions extends SileoOptions {
	id?: string;
	state?: SileoState;
}

interface SileoItem extends InternalSileoOptions {
	id: string;
	instanceId: string;
	exiting?: boolean;
	autoExpandDelayMs?: number;
	autoCollapseDelayMs?: number;
}

type SileoOffsetValue = number | string;
type SileoOffsetConfig = Partial<
	Record<"top" | "right" | "bottom" | "left", SileoOffsetValue>
>;

export interface SileoToasterProps {
	children?: ReactNode;
	position?: SileoPosition;
	offset?: SileoOffsetValue | SileoOffsetConfig;
	options?: Partial<SileoOptions>;
	theme?: 'light' | 'dark' | 'system';
	closeButton?: boolean;
	toastLimit?: number;
}

/* ------------------------------ Global State ------------------------------ */

type SileoListener = (toasts: SileoItem[]) => void;

const store = {
	toasts: [] as SileoItem[],
	listeners: new Set<SileoListener>(),
	position: "top-right" as SileoPosition,
	options: undefined as Partial<SileoOptions> | undefined,
	toastLimit: DEFAULT_TOAST_LIMIT,

	emit() {
		for (const fn of this.listeners) fn(this.toasts);
	},

	update(fn: (prev: SileoItem[]) => SileoItem[]) {
		this.toasts = fn(this.toasts);
		this.emit();
	},
};

let idCounter = 0;
const generateId = () =>
	`${++idCounter}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const timeoutKey = (t: SileoItem) => `${t.id}:${t.instanceId}`;

/* ------------------------------- Toast API -------------------------------- */

const dismissToast = (id: string) => {
	const item = store.toasts.find((t) => t.id === id);
	if (!item || item.exiting) return;

	store.update((prev) =>
		prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)),
	);

	// The toast that was dismissed, not whatever has its id by then: an id shown
	// again while this one leaves is a new toast, and stays.
	setTimeout(
		() =>
			store.update((prev) =>
				prev.filter(
					(t) => !(t.id === id && t.instanceId === item.instanceId),
				),
			),
		EXIT_DURATION,
	);
};

/**
 * How long a toast stays: `undefined` is the default, `null` is no limit (until it is
 * dismissed), and 0 or less is no timer and no autopilot, as before.
 */
const resolveDuration = (duration: number | null | undefined): number | null =>
	duration === undefined ? DEFAULT_TOAST_DURATION : duration;

const resolveAutopilot = (
	opts: InternalSileoOptions,
	duration: number | null,
): { expandDelayMs?: number; collapseDelayMs?: number } => {
	if (opts.autopilot === false) return {};
	if (duration !== null && duration <= 0) return {};
	const cfg = typeof opts.autopilot === "object" ? opts.autopilot : undefined;
	// A toast with no limit opens and folds like any other: nothing to clamp to.
	const clamp = (v: number) =>
		duration === null ? Math.max(0, v) : Math.min(duration, Math.max(0, v));
	return {
		expandDelayMs: clamp(cfg?.expand ?? AUTO_EXPAND_DELAY),
		collapseDelayMs: clamp(cfg?.collapse ?? AUTO_COLLAPSE_DELAY),
	};
};

const mergeOptions = (options: InternalSileoOptions) => ({
	...store.options,
	...options,
	styles: { ...store.options?.styles, ...options.styles },
});

const buildSileoItem = (
	merged: InternalSileoOptions,
	id: string,
	fallbackPosition?: SileoPosition,
): SileoItem => {
	const duration = resolveDuration(merged.duration);
	const auto = resolveAutopilot(merged, duration);
	return {
		...merged,
		id,
		instanceId: generateId(),
		position: merged.position ?? fallbackPosition ?? store.position,
		autoExpandDelayMs: auto.expandDelayMs,
		autoCollapseDelayMs: auto.collapseDelayMs,
	};
};

const createToast = (options: InternalSileoOptions) => {
	const live = store.toasts.filter((t) => !t.exiting);
	const merged = mergeOptions(options);

	const id = merged.id ?? generateId();
	const prev = live.find((t) => t.id === id);
	const item = buildSileoItem(merged, id, prev?.position);

	if (prev) {
		store.update((p) => p.map((t) => (t.id === id ? item : t)));
	} else {
		store.update((p) => [...p.filter((t) => t.id !== id), item]);
	}

	// Store-level hard cap: auto-dismiss oldest when exceeding 3× toastLimit
	const hardCap = store.toastLimit * 3;
	const liveAfter = store.toasts.filter((t) => !t.exiting);
	if (liveAfter.length > hardCap) {
		const excess = liveAfter.slice(0, liveAfter.length - hardCap);
		for (const t of excess) {
			dismissToast(t.id);
		}
	}

	return { id, duration: resolveDuration(merged.duration) };
};

const updateToast = (id: string, options: InternalSileoOptions) => {
	const existing = store.toasts.find((t) => t.id === id);
	if (!existing) return;

	const item = buildSileoItem(mergeOptions(options), id, existing.position);
	store.update((prev) => prev.map((t) => (t.id === id ? item : t)));
};

export interface SileoPromiseOptions<T = unknown> {
	loading: Pick<SileoOptions, "title" | "icon">;
	success: SileoOptions | ((data: T) => SileoOptions);
	error: SileoOptions | ((err: unknown) => SileoOptions);
	action?: SileoOptions | ((data: T) => SileoOptions);
	position?: SileoPosition;
}

export const sileo = {
	show: (opts: SileoOptions) => createToast(opts).id,
	success: (opts: SileoOptions) =>
		createToast({ ...opts, state: "success" }).id,
	error: (opts: SileoOptions) => createToast({ ...opts, state: "error" }).id,
	warning: (opts: SileoOptions) =>
		createToast({ ...opts, state: "warning" }).id,
	info: (opts: SileoOptions) => createToast({ ...opts, state: "info" }).id,
	action: (opts: SileoOptions) => createToast({ ...opts, state: "action" }).id,

	promise: <T,>(
		promise: Promise<T> | (() => Promise<T>),
		opts: SileoPromiseOptions<T>,
	): Promise<T> => {
		const { id } = createToast({
			...opts.loading,
			state: "loading",
			duration: null,
			position: opts.position,
		});

		const p = typeof promise === "function" ? promise() : promise;

		p.then((data) => {
			if (opts.action) {
				const actionOpts =
					typeof opts.action === "function" ? opts.action(data) : opts.action;
				updateToast(id, { ...actionOpts, state: "action", id });
			} else {
				const successOpts =
					typeof opts.success === "function"
						? opts.success(data)
						: opts.success;
				updateToast(id, { ...successOpts, state: "success", id });
			}
		}).catch((err) => {
			const errorOpts =
				typeof opts.error === "function" ? opts.error(err) : opts.error;
			updateToast(id, { ...errorOpts, state: "error", id });
		});

		return p;
	},

	dismiss: dismissToast,

	/**
	 * Whether a toast is still up: shown or waiting its turn, and not on its way
	 * out. False once it was closed, swiped away, dismissed or timed out.
	 */
	has: (id: string) => store.toasts.some((t) => t.id === id && !t.exiting),

	clear: (position?: SileoPosition) =>
		store.update((prev) =>
			position ? prev.filter((t) => t.position !== position) : [],
		),
};

/* ------------------------------ Toaster Component ------------------------- */

const THEME_FILLS = {
	light: '#FFFFFF',
	dark: '#1a1a1a',
} as const;

function useResolvedTheme(theme: 'light' | 'dark' | 'system' | undefined): 'light' | 'dark' {
	const [resolved, setResolved] = useState<'light' | 'dark'>(() => {
		if (theme === 'light' || theme === 'dark') return theme;
		if (typeof window === 'undefined') return 'light';
		return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	});

	useEffect(() => {
		if (theme === 'light' || theme === 'dark') {
			setResolved(theme);
			return;
		}
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		const handler = (e: MediaQueryListEvent) => setResolved(e.matches ? 'dark' : 'light');
		setResolved(mq.matches ? 'dark' : 'light');
		mq.addEventListener('change', handler);
		return () => mq.removeEventListener('change', handler);
	}, [theme]);

	return resolved;
}

export function Toaster({
	children,
	position = "top-right",
	offset,
	options,
	theme,
	closeButton = false,
	toastLimit = DEFAULT_TOAST_LIMIT,
}: SileoToasterProps) {
	const resolvedTheme = useResolvedTheme(theme);
	const [toasts, setToasts] = useState<SileoItem[]>(store.toasts);
	const [activeId, setActiveId] = useState<string>();

	const hoverRef = useRef(false);
	// The toast the pointer is on, so that timers start again if it is taken away
	// from under the pointer: no mouseleave comes from an element that is gone.
	const hoveredIdRef = useRef<string | null>(null);
	const timersRef = useRef(new Map<string, number>());
	// Track when each timer was started and its scheduled duration so we can
	// pause on hover and resume with the remaining time instead of resetting.
	const timerMetaRef = useRef(new Map<string, { startedAt: number; duration: number }>());
	const remainingRef = useRef(new Map<string, number>());
	const listRef = useRef(toasts);
	const latestRef = useRef<string | undefined>(undefined);
	const handlersCache = useRef(
		new Map<
			string,
			{
				enter: MouseEventHandler<HTMLLIElement>;
				leave: MouseEventHandler<HTMLLIElement>;
				dismiss: () => void;
			}
		>(),
	);

	useEffect(() => {
		store.position = position;
		store.toastLimit = toastLimit;
		const fill = theme ? THEME_FILLS[resolvedTheme] : undefined;
		store.options = fill ? { ...options, fill } : options;
	}, [position, options, theme, resolvedTheme, toastLimit]);

	const clearAllTimers = useCallback(() => {
		for (const t of timersRef.current.values()) clearTimeout(t);
		timersRef.current.clear();
		timerMetaRef.current.clear();
	}, []);

	const scheduleItem = useCallback((item: SileoItem, overrideDur?: number) => {
		const key = timeoutKey(item);
		if (timersRef.current.has(key)) return;

		// No limit (null): no timer. It stays until it is dismissed.
		const dur =
			overrideDur ??
			remainingRef.current.get(key) ??
			resolveDuration(item.duration);
		if (dur === null || dur <= 0) return;

		// Clean up any stale remaining entry
		remainingRef.current.delete(key);

		timerMetaRef.current.set(key, { startedAt: Date.now(), duration: dur });
		timersRef.current.set(
			key,
			window.setTimeout(() => {
				timerMetaRef.current.delete(key);
				remainingRef.current.delete(key);
				dismissToast(item.id);
			}, dur),
		);
	}, []);

	const schedule = useCallback((items: SileoItem[]) => {
		if (hoverRef.current) return;
		for (const item of items) {
			if (item.exiting) continue;
			scheduleItem(item);
		}
	}, [scheduleItem]);

	// Pause all timers: snapshot remaining time per key, then clear.
	const pauseAllTimers = useCallback(() => {
		const now = Date.now();
		for (const [key, meta] of timerMetaRef.current) {
			const elapsed = now - meta.startedAt;
			const left = Math.max(0, meta.duration - elapsed);
			remainingRef.current.set(key, left);
		}
		for (const t of timersRef.current.values()) clearTimeout(t);
		timersRef.current.clear();
		timerMetaRef.current.clear();
	}, []);

	useEffect(() => {
		const listener: SileoListener = (next) => setToasts(next);
		store.listeners.add(listener);
		return () => {
			store.listeners.delete(listener);
			clearAllTimers();
		};
	}, [clearAllTimers]);

	useEffect(() => {
		listRef.current = toasts;

		const toastKeys = new Set(toasts.map(timeoutKey));
		const toastIds = new Set(toasts.map((t) => t.id));
		for (const [key, timer] of timersRef.current) {
			if (!toastKeys.has(key)) {
				clearTimeout(timer);
				timersRef.current.delete(key);
				timerMetaRef.current.delete(key);
				remainingRef.current.delete(key);
			}
		}
		// Also clean up remaining entries for removed toasts
		for (const key of remainingRef.current.keys()) {
			if (!toastKeys.has(key)) remainingRef.current.delete(key);
		}
		for (const id of handlersCache.current.keys()) {
			if (!toastIds.has(id)) handlersCache.current.delete(id);
		}
		if (
			hoverRef.current &&
			hoveredIdRef.current !== null &&
			!toastIds.has(hoveredIdRef.current)
		) {
			hoverRef.current = false;
			hoveredIdRef.current = null;
		}

		schedule(toasts);
	}, [toasts, schedule]);

	const handleMouseEnterRef =
		useRef<MouseEventHandler<HTMLLIElement>>(null);
	const handleMouseLeaveRef =
		useRef<MouseEventHandler<HTMLLIElement>>(null);

	handleMouseEnterRef.current = useCallback<
		MouseEventHandler<HTMLLIElement>
	>(() => {
		if (hoverRef.current) return;
		hoverRef.current = true;
		pauseAllTimers();
	}, [pauseAllTimers]);

	handleMouseLeaveRef.current = useCallback<
		MouseEventHandler<HTMLLIElement>
	>(() => {
		if (!hoverRef.current) return;
		hoverRef.current = false;
		schedule(listRef.current);
	}, [schedule]);

	const latest = useMemo(() => {
		for (let i = toasts.length - 1; i >= 0; i--) {
			if (!toasts[i].exiting) return toasts[i].id;
		}
		return undefined;
	}, [toasts]);

	useEffect(() => {
		latestRef.current = latest;
		setActiveId(latest);
	}, [latest]);

	const getHandlers = useCallback((toastId: string) => {
		let cached = handlersCache.current.get(toastId);
		if (cached) return cached;

		cached = {
			enter: ((e) => {
				setActiveId((prev) => (prev === toastId ? prev : toastId));
				hoveredIdRef.current = toastId;
				handleMouseEnterRef.current?.(e);
			}) as MouseEventHandler<HTMLLIElement>,
			leave: ((e) => {
				setActiveId((prev) =>
					prev === latestRef.current ? prev : latestRef.current,
				);
				hoveredIdRef.current = null;
				handleMouseLeaveRef.current?.(e);
			}) as MouseEventHandler<HTMLLIElement>,
			dismiss: () => dismissToast(toastId),
		};

		handlersCache.current.set(toastId, cached);
		return cached;
	}, []);

	const getViewportStyle = useCallback(
		(pos: SileoPosition): CSSProperties | undefined => {
			if (offset === undefined) return undefined;

			const o =
				typeof offset === "object"
					? offset
					: { top: offset, right: offset, bottom: offset, left: offset };

			const s: CSSProperties = {};
			const px = (v: SileoOffsetValue) =>
				typeof v === "number" ? `${v}px` : v;

			if (pos.startsWith("top") && o.top) s.top = px(o.top);
			if (pos.startsWith("bottom") && o.bottom) s.bottom = px(o.bottom);
			if (pos.endsWith("left") && o.left) s.left = px(o.left);
			if (pos.endsWith("right") && o.right) s.right = px(o.right);

			return s;
		},
		[offset],
	);

	const activePositions = useMemo(() => {
		const map = new Map<SileoPosition, SileoItem[]>();
		for (const t of toasts) {
			const pos = t.position ?? position;
			const arr = map.get(pos);
			if (arr) {
				arr.push(t);
			} else {
				map.set(pos, [t]);
			}
		}
		return map;
	}, [toasts, position]);

	return (
		<>
			{children}
			{Array.from(activePositions, ([pos, items]) => {
				const pill = pillAlign(pos);
				const expand = expandDir(pos);

				// Visibility split: only the first toastLimit non-exiting toasts are visible
				let visibleCount = 0;
				const visibilityMap = new Map<string, boolean>();
				for (const item of items) {
					if (item.exiting) {
						visibilityMap.set(item.id, true);
					} else {
						visibleCount++;
						visibilityMap.set(item.id, visibleCount <= toastLimit);
					}
				}

				return (
					<section
						key={pos}
						data-sileo-viewport
						data-position={pos}
						data-theme={theme ? resolvedTheme : undefined}
						aria-live="polite"
						style={getViewportStyle(pos)}
					>
						<ol data-sileo-list>
							{items.map((item) => {
								const h = getHandlers(item.id);
								const visible = visibilityMap.get(item.id) ?? true;
								return (
									<Sileo
										key={item.id}
										id={item.id}
										state={item.state}
										title={item.title}
										description={item.description}
										position={pill}
										expand={expand}
										icon={item.icon}
										fill={item.fill}
										styles={item.styles}
										button={item.button}
										roundness={item.roundness}
										exiting={item.exiting}
										autoExpandDelayMs={item.autoExpandDelayMs}
										autoCollapseDelayMs={item.autoCollapseDelayMs}
										refreshKey={item.instanceId}
										canExpand={activeId === undefined || activeId === item.id}
										onMouseEnter={h.enter}
										onMouseLeave={h.leave}
										onDismiss={h.dismiss}
										closeButton={closeButton}
										visible={visible}
									/>
								);
							})}
						</ol>
					</section>
				);
			})}
		</>
	);
}
