using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;

internal static class PaletteWindowTests
{
    private static readonly IntPtr Main = new IntPtr(1), Frame = new IntPtr(2), Other = new IntPtr(3);

    private sealed class Desktop : PaletteWindow.Desktop
    {
        internal IntPtr[] Exact = { Frame };
        internal IntPtr[] All = { Main, Other, Frame };
        internal IntPtr Active = Main;
        internal bool VisibleFrame, RefuseFocus, RefuseShow, HiddenRoot;
        internal int FramePid = 42;
        internal int ShowCount, HideCount, FocusRetries;

        internal override IEnumerable<IntPtr> TopLevel(string caption) => caption == null ? All : Exact;
        internal override bool HasCaption(IntPtr window, string caption)
        {
            if (window != Frame) throw new Exception("Inspected an unrelated window");
            return caption == "PRE Quick Apply";
        }
        internal override IntPtr RootOwner(IntPtr window) => HiddenRoot ? new IntPtr(4) : Main;
        internal override IntPtr DirectOwner(IntPtr window) => Main;
        internal override int ProcessId(IntPtr window) => window == Frame ? FramePid : window == Other ? 99 : 42;
        internal override bool Visible(IntPtr window) => window == Main || (window == Frame && VisibleFrame);
        internal override IntPtr Foreground => Active;
        internal override void RetryForeground(IntPtr window, int pid) => FocusRetries++;
        internal override bool RequestForeground(IntPtr window)
        {
            if (RefuseFocus) return false;
            Active = window;
            return true;
        }
        internal override void Show(IntPtr window, int command)
        {
            if (window != Frame) throw new Exception("Touched a non-palette window");
            if (command == 5) { VisibleFrame = !RefuseShow; ShowCount++; }
            else if (command == 0) { VisibleFrame = false; HideCount++; }
            else throw new Exception("Unexpected show command");
        }
    }

    public static void Run()
    {
        var desktop = new Desktop();
        var palette = new PaletteWindow(pid => pid == 42, desktop);
        void Press(string action, string detail)
        {
            using var pipe = new StringWriter();
            Program.Activate(palette, 42, Stopwatch.StartNew(), pipe);
            using var lines = new StringReader(pipe.ToString());
            var command = lines.ReadLine();
            var log = lines.ReadLine();
            Console.WriteLine(log);
            if (command != action || !log.StartsWith("hotkey " + action + " ") ||
                !log.EndsWith("ms " + detail) || lines.ReadLine() != null)
                throw new Exception("Unexpected activation: " + pipe);
        }

        desktop.RefuseFocus = true;
        Press("shown", "focus-pending");
        if (!desktop.VisibleFrame || desktop.ShowCount != 1) throw new Exception("Did not SW_SHOW");
        if (desktop.FocusRetries != 1) throw new Exception("Did not retry rejected foreground request");
        desktop.RefuseFocus = false;
        desktop.Exact = Array.Empty<IntPtr>();
        Press("shown", "foreground");
        desktop.HiddenRoot = true;
        desktop.Exact = new[] { Frame };
        if (!palette.Hide() || desktop.Active != Main || desktop.HideCount != 1)
            throw new Exception("SW_HIDE did not return focus to Premiere");
        desktop.HiddenRoot = false;
        desktop.Exact = Array.Empty<IntPtr>();
        Press("shown", "foreground");
        if (desktop.Active != Frame || !desktop.VisibleFrame) throw new Exception("Hidden frame lost");
        desktop.Active = Other;
        if (!palette.Hide() || desktop.Active != Other) throw new Exception("Stole foreground on delayed hide");

        desktop.Exact = new[] { Frame, new IntPtr(5) };
        Press("open", "ambiguous-frame");
        desktop.Exact = Array.Empty<IntPtr>();
        desktop.RefuseShow = true;
        Press("open", "not-visible");
        desktop.All = new[] { Main, Other };
        Press("open", "no-frame");
        desktop.Exact = new[] { Frame };
        desktop.FramePid = 99;
        Press("open", "owner-or-pid");
        if (desktop.ShowCount != 4) throw new Exception("Touched an unverified frame");
        Console.WriteLine("Windows palette activation tests passed.");
    }
}
