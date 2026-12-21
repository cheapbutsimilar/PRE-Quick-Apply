// This process is owned by the invisible CEP extension. It never registers a
// system-wide shortcut, suppresses input, or sends keystrokes to the extension.
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;

internal static class Program
{
    [StructLayout(LayoutKind.Sequential)]
    private struct GuiThreadInfo
    {
        public int Size, Flags;
        public IntPtr Active, Focus, Capture, MenuOwner, MoveSize, Caret;
        public int Left, Top, Right, Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct CursorInfo
    {
        public int Size, Flags;
        public IntPtr Cursor;
        public int X, Y;
    }

    [DllImport("user32.dll")] private static extern bool GetCursorInfo(ref CursorInfo info);
    [DllImport("user32.dll")] private static extern IntPtr LoadCursor(IntPtr instance, IntPtr id);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
    [DllImport("user32.dll")] private static extern bool GetGUIThreadInfo(uint thread, ref GuiThreadInfo info);
    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, StringBuilder name, int length);

    private static bool Down(int key) => GetAsyncKeyState(key) < 0;

    private static bool IsPremiere(int pid)
    {
        try
        {
            using (var process = Process.GetProcessById(pid))
            {
                string name = process.ProcessName;
                return name.Equals("Adobe Premiere Pro", StringComparison.OrdinalIgnoreCase)
                    || name.Equals("Adobe Premiere Pro (Beta)", StringComparison.OrdinalIgnoreCase)
                    || name.Equals("Adobe Premiere", StringComparison.OrdinalIgnoreCase)
                    || name.Equals("Adobe Premiere (Beta)", StringComparison.OrdinalIgnoreCase);
            }
        }
        catch (ArgumentException) { return false; }
        catch (InvalidOperationException) { return false; }
        catch (System.ComponentModel.Win32Exception) { return false; }
    }

    private static string WindowClass(IntPtr window)
    {
        var name = new StringBuilder(256);
        GetClassName(window, name, name.Capacity);
        return name.ToString();
    }

    // Premiere has both native edit controls and custom controls. Inspect
    // accessibility metadata only on a matching chord. Never read text values.
    private static bool CanOpen(IntPtr window, uint thread, int pid)
    {
        var info = new GuiThreadInfo { Size = Marshal.SizeOf(typeof(GuiThreadInfo)) };
        if (!GetGUIThreadInfo(thread, ref info) || info.Focus == IntPtr.Zero ||
            info.Caret != IntPtr.Zero || info.Capture != IntPtr.Zero ||
            info.MenuOwner != IntPtr.Zero || (info.Flags & 0x1e) != 0 ||
            WindowClass(window) == "#32770") return false;
        // Custom title tools can expose an I-beam with no Win32 caret.
        var cursor = new CursorInfo { Size = Marshal.SizeOf(typeof(CursorInfo)) };
        if (GetCursorInfo(ref cursor) && cursor.Flags == 1 &&
            cursor.Cursor == LoadCursor(IntPtr.Zero, new IntPtr(32513))) return false; // IDC_IBEAM
        IntPtr originalFocus = info.Focus;
        GetWindowThreadProcessId(info.Focus, out int focusPid);
        string focus = WindowClass(info.Focus);
        if (focusPid != pid || focus.Length == 0 ||
            focus.IndexOf("edit", StringComparison.OrdinalIgnoreCase) >= 0 ||
            focus.StartsWith("Chrome_", StringComparison.OrdinalIgnoreCase) ||
            focus.StartsWith("ComboBox", StringComparison.OrdinalIgnoreCase)) return false;

        try
        {
            var element = AutomationElement.FocusedElement;
            if (element == null) return false;
            var state = element.Current;
            var type = state.ControlType;
            if (state.ProcessId != pid || state.IsPassword || type == ControlType.Edit ||
                type == ControlType.Document || type == ControlType.ComboBox) return false;
            if (element.TryGetCurrentPattern(ValuePattern.Pattern, out object pattern)
                && !((ValuePattern)pattern).Current.IsReadOnly) return false;
        }
        catch (ElementNotAvailableException) { return false; }
        catch (InvalidOperationException) { return false; }
        catch (COMException) { return false; }

        // Focus can change while Windows queries the accessibility provider.
        return GetForegroundWindow() == window && GetGUIThreadInfo(thread, ref info)
            && info.Caret == IntPtr.Zero && info.Focus == originalFocus;
    }

    private static void Listen(int key, int modifiers)
    {
        var shortcut = new Shortcut(key, modifiers, IsPremiere, Down);
        Console.WriteLine("ready");
        while (true)
        {
            Thread.Sleep(12);
            IntPtr window = GetForegroundWindow();
            uint thread = GetWindowThreadProcessId(window, out int pid);
            if (shortcut.Pressed(thread == 0 ? 0 : pid) && CanOpen(window, thread, pid))
                Console.WriteLine("open");
        }
    }

    private static int Main(string[] args)
    {
        if (args.Length != 2 || !int.TryParse(args[0], out int key) ||
            !int.TryParse(args[1], out int modifiers) || modifiers < 0 || modifiers > 7) return 1;
        bool functionKey = key >= 112 && key <= 123;
        if (!functionKey && (modifiers == 0 ||
            !(key == 32 || key >= 48 && key <= 57 || key >= 65 && key <= 90))) return 1;

        // A closed stdin pipe also stops the process if CEP crashes or quits.
        var listener = new Thread(() => Listen(key, modifiers)) { IsBackground = true };
        listener.Start();
        Console.ReadLine();
        return 0;
    }
}
