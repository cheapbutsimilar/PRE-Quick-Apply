// This process is owned by the invisible CEP extension. It never registers a
// system-wide shortcut, suppresses input, or sends keystrokes to the extension.
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.IO;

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

    // Synchronous Win32 metadata only. Never query UIA or read control text.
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
        GetWindowThreadProcessId(info.Focus, out int focusPid);
        return focusPid == pid && Shortcut.AllowsFocus(WindowClass(info.Focus))
            && GetForegroundWindow() == window;
    }

    // stdin is a private launcher pipe. Serialize commands and key edges on the
    // same thread. Only a validated key edge can request a window at startup.
    private static int hideRequested;

    internal static void Activate(PaletteWindow palette, int pid, Stopwatch elapsed, TextWriter output)
    {
        string action = palette.Show(pid) ? "shown" : "open";
        long ms = elapsed.ElapsedMilliseconds;
        output.WriteLine(action);
        output.WriteLine($"hotkey {action} {ms}ms {palette.Detail}");
    }

    private static void Listen(int key, int modifiers)
    {
        var shortcut = new Shortcut(key, modifiers, IsPremiere, Down);
        var palette = new PaletteWindow(IsPremiere);
        Console.WriteLine("ready");
        while (true)
        {
            Thread.Sleep(8);
            if (Interlocked.Exchange(ref hideRequested, 0) != 0)
                Console.WriteLine(palette.Hide() ? "hidden" : "miss");

            IntPtr window = GetForegroundWindow();
            uint thread = GetWindowThreadProcessId(window, out int pid);
            if (!shortcut.Pressed(thread == 0 ? 0 : pid)) continue;
            var elapsed = Stopwatch.StartNew();
            if (CanOpen(window, thread, pid)) Activate(palette, pid, elapsed, Console.Out);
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
        string command;
        while ((command = Console.ReadLine()) != null)
            if (command == "hide") Interlocked.Exchange(ref hideRequested, 1);
        return 0;
    }
}
