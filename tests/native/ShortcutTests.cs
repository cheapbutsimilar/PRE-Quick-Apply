using System;
using System.Collections.Generic;

internal static class ShortcutTests
{
    public static void Main()
    {
        // Run the actual polling state machine with deterministic foreground and key samples.
        var keys = new HashSet<int>();
        var reads = 0;
        bool Down(int key) { reads++; return keys.Contains(key); }
        bool Premiere(int pid) => pid == 42;
        var shortcut = new Shortcut(67, 4, Premiere, Down);
        void Sample(string label, int pid, bool expected, params int[] pressed)
        {
            keys.Clear();
            keys.UnionWith(pressed);
            if (shortcut.Pressed(pid) != expected) throw new Exception(label);
        }

        Sample("other app", 99, false, 16, 67);
        Sample("desktop", 0, false, 16, 67);
        if (reads != 0) throw new Exception("read key state while outside Premiere");
        Sample("key held while switching", 42, false, 16, 67);
        Sample("release", 42, false);
        Sample("C alone", 42, false, 67);
        Sample("modifier after key", 42, false, 67, 16);
        Sample("release", 42, false);
        Sample("Ctrl+Shift+C", 42, false, 17, 16, 67);
        Sample("release", 42, false);
        Sample("Win+Shift+C", 42, false, 91, 16, 67);
        Sample("release", 42, false);
        Sample("Shift+C", 42, true, 16, 67);
        Sample("auto-repeat", 42, false, 16, 67);
        Sample("release C", 42, false, 16);
        Sample("press again", 42, true, 16, 67);
        shortcut = new Shortcut(119, 0, Premiere, Down);
        Sample("release", 42, false);
        Sample("old binding", 42, false, 16, 67);
        Sample("F8", 42, true, 119);
        shortcut = new Shortcut(67, 3, Premiere, Down);
        Sample("release", 42, false);
        Sample("AltGr", 42, false, 165, 18, 17, 67);
        Sample("release", 42, false);
        Sample("Ctrl+Alt+C", 42, true, 18, 17, 67);
        Console.WriteLine("Windows shortcut state tests passed.");

        foreach (var name in new[] { "", "Edit", "RichEdit20W", "Chrome_WidgetWin_1", "ComboBoxEx32", "#32770" })
            if (Shortcut.AllowsFocus(name)) throw new Exception("Unsafe focus: " + name);
        if (!Shortcut.AllowsFocus("PremiereTimeline")) throw new Exception("Timeline blocked");
        Console.WriteLine("Win32 focus class tests passed.");
        PaletteWindowTests.Run();
    }
}
