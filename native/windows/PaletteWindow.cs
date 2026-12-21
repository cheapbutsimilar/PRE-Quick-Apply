using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

// Only owned, top-level modeless windows qualify. Never use the foreground
// window as a fallback target and never send WM_CLOSE to Premiere.
internal sealed class PaletteWindow
{
    private const int SW_HIDE = 0, SW_SHOW = 5;
    private const string Caption = "PRE Quick Apply";
    private readonly Func<int, bool> isPremiere;
    private readonly Desktop desktop;
    private int host;

    public PaletteWindow(Func<int, bool> isPremiere, Desktop desktop = null)
    {
        this.isPremiere = isPremiere;
        this.desktop = desktop ?? new Desktop();
    }

    public string Detail { get; private set; }

    // Resolve afresh for each operation: CEP may destroy the frame, and Windows
    // can reuse its numeric handle. Match a caption, never inspect edit values.
    private IntPtr Find(int pid)
    {
        Detail = "no-frame";
        IntPtr match = IntPtr.Zero;
        // Both APIs include SW_HIDE windows. Try the exact top-level caption
        // first, independent of Premiere's version-specific frame class.
        foreach (bool fallback in new[] { false, true })
        {
            foreach (IntPtr frame in desktop.TopLevel(fallback ? null : Caption))
            {
                int framePid = desktop.ProcessId(frame);
                IntPtr owner = desktop.RootOwner(frame);
                if (owner == IntPtr.Zero || owner == frame || framePid == 0 ||
                    desktop.ProcessId(owner) != framePid || (pid != 0 ? framePid != pid : !isPremiere(framePid)))
                {
                    if (!fallback) Detail = "owner-or-pid";
                    continue;
                }
                if (fallback && !desktop.HasCaption(frame, Caption)) continue;
                if (match != IntPtr.Zero)
                {
                    Detail = "ambiguous-frame";
                    return IntPtr.Zero;
                }
                match = frame;
            }
            if (match != IntPtr.Zero) break;
        }
        return match;
    }

    public bool Hide()
    {
        IntPtr frame = Find(host);
        if (frame == IntPtr.Zero) return false;
        if (!desktop.Visible(frame)) return true;
        bool active = desktop.Foreground == frame;
        IntPtr owner = desktop.RootOwner(frame);
        // A hidden root owner can sit above Premiere's visible application window.
        if (!desktop.Visible(owner)) owner = desktop.DirectOwner(frame);
        desktop.Show(frame, SW_HIDE);
        if (desktop.Visible(frame)) return false;
        // SW_HIDE normally activates the owner. Don't steal focus on a late hide.
        if (active && owner != IntPtr.Zero && owner != frame && desktop.Visible(owner) &&
            desktop.ProcessId(owner) == desktop.ProcessId(frame) && desktop.Foreground != owner)
            desktop.Activate(owner);
        return true;
    }

    public bool Show(int pid)
    {
        host = pid;
        IntPtr frame = Find(pid);
        if (frame == IntPtr.Zero) return false;
        desktop.Show(frame, SW_SHOW);
        if (!desktop.Visible(frame))
        {
            Detail = "not-visible";
            return false;
        }
        // Foreground permission and visibility are independent. Never reopen a
        // live renderer just because Windows refused a foreground request.
        Detail = desktop.Activate(frame) ? "foreground" : "focus-pending";
        return true;
    }

    // Keep the Win32 boundary replaceable for the cross-platform shortcut tests.
    internal class Desktop
    {
        private const int GA_ROOTOWNER = 3, GW_OWNER = 4;
        private delegate bool EnumProc(IntPtr window, IntPtr data);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string title);
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc callback, IntPtr data);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr window, StringBuilder text, int length);
        [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr window, int flag);
        [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr window, int command);
        [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
        [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint from, uint to, bool attach);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
        [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int command);
        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr window);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);

        internal virtual IEnumerable<IntPtr> TopLevel(string caption)
        {
            var frames = new List<IntPtr>();
            if (caption == null)
                EnumWindows((window, _) => { frames.Add(window); return true; }, IntPtr.Zero);
            else
            {
                IntPtr frame = IntPtr.Zero;
                while ((frame = FindWindowEx(IntPtr.Zero, frame, null, caption)) != IntPtr.Zero)
                    frames.Add(frame);
            }
            return frames;
        }

        internal virtual bool HasCaption(IntPtr frame, string caption)
        {
            // Read only the verified top-level caption. For an untitled wrapper,
            // match only a named CEF window, never arbitrary child controls.
            var title = new StringBuilder(256);
            GetWindowText(frame, title, title.Capacity);
            string text = title.ToString().Trim();
            return text == caption || (text.Length == 0 &&
                (FindWindowEx(frame, IntPtr.Zero, "Chrome_WidgetWin_0", caption) != IntPtr.Zero ||
                 FindWindowEx(frame, IntPtr.Zero, "Chrome_WidgetWin_1", caption) != IntPtr.Zero ||
                 FindWindowEx(frame, IntPtr.Zero, "CefBrowserWindow", caption) != IntPtr.Zero));
        }

        internal virtual IntPtr RootOwner(IntPtr window) => GetAncestor(window, GA_ROOTOWNER);
        internal virtual IntPtr DirectOwner(IntPtr window) => GetWindow(window, GW_OWNER);
        internal virtual int ProcessId(IntPtr window)
        {
            GetWindowThreadProcessId(window, out int pid);
            return pid;
        }
        internal virtual bool Visible(IntPtr window) => IsWindowVisible(window);
        internal virtual void Show(IntPtr window, int command) => ShowWindow(window, command);
        internal virtual IntPtr Foreground => GetForegroundWindow();

        internal bool Activate(IntPtr window)
        {
            IntPtr foreground = Foreground;
            if (foreground == window) return true;
            int pid = ProcessId(window);
            if (pid == 0 || (foreground != IntPtr.Zero && ProcessId(foreground) != pid)) return false;
            if (!RequestForeground(window)) RetryForeground(window, pid);
            return Foreground == window;
        }

        internal virtual bool RequestForeground(IntPtr window) => SetForegroundWindow(window);

        internal virtual void RetryForeground(IntPtr window, int pid)
        {
            // Retry only while Premiere still has the foreground. Never attach
            // to a different application or keep input queues joined while polling.
            uint thread = GetWindowThreadProcessId(Foreground, out int foregroundPid);
            if (thread == 0 || foregroundPid != pid) return;
            uint caller = GetCurrentThreadId();
            bool attached = caller != thread && AttachThreadInput(caller, thread, true);
            try
            {
                BringWindowToTop(window);
                SetForegroundWindow(window);
            }
            finally
            {
                if (attached) AttachThreadInput(caller, thread, false);
            }
        }
    }
}
