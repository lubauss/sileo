import { ReactNode } from 'react';

type SileoState = "success" | "loading" | "error" | "warning" | "info" | "action";
interface SileoStyles {
    title?: string;
    description?: string;
    badge?: string;
    button?: string;
}
interface SileoButton {
    title: string;
    onClick: () => void;
}
declare const SILEO_POSITIONS: readonly ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];
type SileoPosition = (typeof SILEO_POSITIONS)[number];
interface SileoOptions {
    title?: string;
    description?: ReactNode | string;
    position?: SileoPosition;
    duration?: number | null;
    icon?: ReactNode | null;
    styles?: SileoStyles;
    fill?: string;
    roundness?: number;
    autopilot?: boolean | {
        expand?: number;
        collapse?: number;
    };
    button?: SileoButton;
}

type SileoOffsetValue = number | string;
type SileoOffsetConfig = Partial<Record<"top" | "right" | "bottom" | "left", SileoOffsetValue>>;
interface SileoToasterProps {
    children?: ReactNode;
    position?: SileoPosition;
    offset?: SileoOffsetValue | SileoOffsetConfig;
    options?: Partial<SileoOptions>;
    theme?: 'light' | 'dark' | 'system';
    closeButton?: boolean;
    toastLimit?: number;
}
interface SileoPromiseOptions<T = unknown> {
    loading: Pick<SileoOptions, "title" | "icon">;
    success: SileoOptions | ((data: T) => SileoOptions);
    error: SileoOptions | ((err: unknown) => SileoOptions);
    action?: SileoOptions | ((data: T) => SileoOptions);
    position?: SileoPosition;
}
declare const sileo: {
    show: (opts: SileoOptions) => string;
    success: (opts: SileoOptions) => string;
    error: (opts: SileoOptions) => string;
    warning: (opts: SileoOptions) => string;
    info: (opts: SileoOptions) => string;
    action: (opts: SileoOptions) => string;
    promise: <T>(promise: Promise<T> | (() => Promise<T>), opts: SileoPromiseOptions<T>) => Promise<T>;
    dismiss: (id: string) => void;
    /**
     * Whether a toast is still up: shown or waiting its turn, and not on its way
     * out. False once it was closed, swiped away, dismissed or timed out.
     */
    has: (id: string) => boolean;
    clear: (position?: SileoPosition) => void;
};
declare function Toaster({ children, position, offset, options, theme, closeButton, toastLimit, }: SileoToasterProps): any;

interface SonnerCompatOptions {
    description?: ReactNode | string;
    duration?: number | null;
    action?: {
        label: string;
        onClick: () => void;
    };
    id?: string;
}
type ToastFn = {
    (msg: string | ReactNode, opts?: SonnerCompatOptions): string;
    success: (msg: string | ReactNode, opts?: SonnerCompatOptions) => string;
    error: (msg: string | ReactNode, opts?: SonnerCompatOptions) => string;
    warning: (msg: string | ReactNode, opts?: SonnerCompatOptions) => string;
    info: (msg: string | ReactNode, opts?: SonnerCompatOptions) => string;
    dismiss: typeof sileo.dismiss;
    promise: typeof sileo.promise;
};
declare const toast: ToastFn;

export { Toaster, sileo, toast };
export type { SileoButton, SileoOptions, SileoPosition, SileoState, SileoStyles, SileoToasterProps };
//# sourceMappingURL=index.d.mts.map
