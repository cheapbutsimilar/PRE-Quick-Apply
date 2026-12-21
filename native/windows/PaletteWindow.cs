using System;
using System.Runtime.InteropServices;

// Only owned, top-level modeless windows qualify. Never use the foreground
// window as a fallback target and never send WM_CLOSE to Premiere.
internal sealed class PaletteWindow
{
    private const int SW_HIDE = 0, SW_SHOW = 5, GA_ROOTOWNER = 3;
    private const string Caption = "PRE Quick Apply";
    private readonly Func<int, bool> isPremiere;
    private int host;

    public PaletteWindow(Func<int, bool> isPremiere) { this.isPremiere = isPremiere; }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string title);
    [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr window, int flag);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);

    // Resolve afresh for each operation: CEP may destroy the frame, and Windows
    // can reuse its numeric handle. Match a caption, never inspect edit values.
    private IntPtr Find(int pid)
    {
        IntPtr frame = IntPtr.Zero, match = IntPtr.Zero;
        while ((frame = FindWindowEx(IntPtr.Zero, frame, null, Caption)) != IntPtr.Zero)
        {
            IntPtr owner = GetAncestor(frame, GA_ROOTOWNER);
            if (owner == frame || owner == IntPtr.Zero) continue;
            GetWindowThreadProcessId(owner, out int ownerPid);
            GetWindowThreadProcessId(frame, out int framePid);
            if (framePid != ownerPid || (pid != 0 ? ownerPid != pid : !isPremiere(ownerPid))) continue;
            if (match != IntPtr.Zero) return IntPtr.Zero;
            match = frame;
        }
        return match;
    }

    public bool Exists(int pid)
    {
        host = pid;
        return Find(pid) != IntPtr.Zero;
    }

    public bool Hide()
    {
        IntPtr frame = Find(host);
        if (frame == IntPtr.Zero || !IsWindowVisible(frame)) return false;
        ShowWindow(frame, SW_HIDE);
        return !IsWindowVisible(frame);
    }

    public bool Show(int pid)
    {
        host = pid;
        IntPtr frame = Find(pid);
        if (frame == IntPtr.Zero) return false;
        ShowWindow(frame, SW_SHOW);
        return IsWindowVisible(frame) && SetForegroundWindow(frame);
    }
}
