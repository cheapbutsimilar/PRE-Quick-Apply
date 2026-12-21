using System;

// Per-listener state. Sample only the configured key, and only for Premiere.
// Consume the rising edge even when a focused editor later vetoes activation.
internal sealed class Shortcut
{
    private readonly int key, modifiers;
    private readonly Func<int, bool> isPremiere, down;
    private int lastPid;
    private bool premiere, held;

    public Shortcut(int key, int modifiers, Func<int, bool> isPremiere, Func<int, bool> down)
    {
        this.key = key;
        this.modifiers = modifiers;
        this.isPremiere = isPremiere;
        this.down = down;
    }

    public bool InPremiere => premiere;

    public static bool AllowsFocus(string name) =>
        !string.IsNullOrEmpty(name) &&
        name.IndexOf("edit", StringComparison.OrdinalIgnoreCase) < 0 &&
        !name.StartsWith("Chrome_", StringComparison.OrdinalIgnoreCase) &&
        !name.StartsWith("ComboBox", StringComparison.OrdinalIgnoreCase) &&
        name != "#32770";

    public bool Pressed(int pid)
    {
        if (pid != lastPid)
        {
            lastPid = pid;
            premiere = pid != 0 && isPremiere(pid);
            held = true; // Ignore keys carried over from another application.
        }
        if (!premiere) return false;
        if (!down(key)) { held = false; return false; }
        if (held) return false;
        held = true;

        // MOD_ALT, MOD_CONTROL, MOD_SHIFT. Reject Windows keys and AltGr.
        int actual = (down(0x12) ? 1 : 0) | (down(0x11) ? 2 : 0) | (down(0x10) ? 4 : 0);
        return actual == modifiers && !down(0x5b) && !down(0x5c) && !(down(0xa5) && down(0x11));
    }
}
