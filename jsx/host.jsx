/*
 * PRE Quick Apply - ExtendScript host for Adobe Premiere Pro (CEP bridge)
 *
 * Written in strict ES3 (ExtendScript): no let/const, arrow functions, JSON,
 * Array#indexOf/forEach/map, String#trim, trailing commas or reserved-word
 * property names. `tests/host-jsx.test.ts` parses this file with acorn
 * (ecmaVersion 3) and runs it against the mocked Premiere DOM.
 *
 * Panel -> host protocol:
 *   PQA.dispatch("<command>", "<JSON payload>")  ->  '{"ok":true,"data":...}'
 *                                                 |  '{"ok":false,"error":"...","code":"..."}'
 *
 * Commands: ping, getContext, listInstalled, apply, applyPreset, capturePreset,
 *           diffRun, diffBlend, diffContrast, diffCompare, diffRestore, diffState
 */

var PQA = (function () {
    var VERSION = "1.0.1";
    var TPS = 254016000000; // Premiere ticks per second
    var G = (typeof $ !== "undefined" && $ && $.global) ? $.global : {};
    if (!G.PQA_DIFF) { G.PQA_DIFF = {}; }

    var MATCH_OPACITY = "AE.ADBE Opacity";
    var MATCH_CROP = "AE.ADBE Crop";
    var MATCH_LEVELS = "AE.ADBE Easy Levels2";
    var MATCH_BC = "AE.ADBE Brightness & Contrast 2";
    var INSPECT_NAME = "PQA Inspect";

    /* ------------------------------------------------------------------ */
    /* JSON (ExtendScript has none)                                        */
    /* ------------------------------------------------------------------ */

    function quote(s) {
        var out = "\"";
        for (var i = 0; i < s.length; i++) {
            var c = s.charAt(i);
            var code = s.charCodeAt(i);
            if (c === "\"") { out += "\\\""; }
            else if (c === "\\") { out += "\\\\"; }
            else if (c === "\n") { out += "\\n"; }
            else if (c === "\r") { out += "\\r"; }
            else if (c === "\t") { out += "\\t"; }
            else if (code < 32 || code === 0x2028 || code === 0x2029) {
                var hex = code.toString(16);
                while (hex.length < 4) { hex = "0" + hex; }
                out += "\\u" + hex;
            } else { out += c; }
        }
        return out + "\"";
    }

    function stringify(v) {
        if (v === null || v === undefined) { return "null"; }
        var t = typeof v;
        if (t === "number") { return isFinite(v) ? String(v) : "null"; }
        if (t === "boolean") { return v ? "true" : "false"; }
        if (t === "string") { return quote(v); }
        if (t === "function") { return "null"; }
        if (v instanceof Array) {
            var parts = [];
            for (var i = 0; i < v.length; i++) { parts.push(stringify(v[i])); }
            return "[" + parts.join(",") + "]";
        }
        var props = [];
        for (var k in v) {
            if (!v.hasOwnProperty(k)) { continue; }
            if (v[k] === undefined || typeof v[k] === "function") { continue; }
            props.push(quote(k) + ":" + stringify(v[k]));
        }
        return "{" + props.join(",") + "}";
    }

    function parse(s) {
        if (!s) { return {}; }
        // Payloads are produced by the panel with JSON.stringify - trusted input.
        return eval("(" + s + ")");
    }

    /* ------------------------------------------------------------------ */
    /* Small ES3 helpers                                                   */
    /* ------------------------------------------------------------------ */

    function PQAError(code, message) {
        var e = new Error(message);
        e.pqaCode = code;
        return e;
    }

    function inArray(arr, v) {
        for (var i = 0; i < arr.length; i++) { if (arr[i] === v) { return true; } }
        return false;
    }

    function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }

    function clamp(n, lo, hi) { return n < lo ? lo : (n > hi ? hi : n); }

    function toArray(list) {
        var out = [];
        if (!list) { return out; }
        if (list instanceof Array) { return list; }
        if (typeof list === "string") {
            var parts = list.split(/[;\n]/);
            for (var i = 0; i < parts.length; i++) { if (trim(parts[i])) { out.push(trim(parts[i])); } }
            return out;
        }
        var n = list.length !== undefined ? list.length : list.numItems;
        for (var j = 0; j < n; j++) { out.push(list[j]); }
        return out;
    }

    function ticksOf(t) {
        if (t === null || t === undefined) { return 0; }
        if (typeof t === "number") { return t; }
        if (typeof t === "string") { return parseFloat(t); }
        if (t.ticks !== undefined) { return parseFloat(t.ticks); }
        if (t.seconds !== undefined) { return t.seconds * TPS; }
        if (t.secs !== undefined) { return parseFloat(t.secs) * TPS; }
        return 0;
    }

    function makeTime(ticks) {
        var t = new Time();
        t.ticks = String(Math.round(ticks));
        return t;
    }

    function log(msg, level) {
        try { app.setSDKEventMessage("PRE Quick Apply: " + msg, level || "info"); } catch (e) { /* optional */ }
    }

    /* ------------------------------------------------------------------ */
    /* Sequence / track helpers                                            */
    /* ------------------------------------------------------------------ */

    function activeSeq() {
        var seq = app.project ? app.project.activeSequence : null;
        if (!seq) { throw PQAError("NO_SEQUENCE", "No active sequence - open a sequence in the Timeline."); }
        return seq;
    }

    function frameTicks(seq) {
        var tb = seq.timebase ? parseFloat(seq.timebase) : 0;
        return tb > 0 ? tb : TPS / 25;
    }

    function tracksOf(seq, type) { return type === "audio" ? seq.audioTracks : seq.videoTracks; }

    function sameItem(a, b) {
        if (a.nodeId && b.nodeId) { return a.nodeId === b.nodeId; }
        return Math.abs(ticksOf(a.start) - ticksOf(b.start)) < 1 && a.name === b.name;
    }

    function entryFor(type, trackIdx, index, item) {
        return {
            item: item,
            type: type,
            track: trackIdx,
            index: index,
            start: ticksOf(item.start),
            end: ticksOf(item.end)
        };
    }

    function locate(seq, item) {
        var type = item.mediaType === "Audio" ? "audio" : "video";
        var tracks = tracksOf(seq, type);
        for (var t = 0; t < tracks.numTracks; t++) {
            var clips = tracks[t].clips;
            for (var c = 0; c < clips.numItems; c++) {
                if (sameItem(clips[c], item)) { return entryFor(type, t, c, clips[c]); }
            }
        }
        return null;
    }

    function sortEntries(list) {
        list.sort(function (a, b) { return a.track !== b.track ? a.track - b.track : a.start - b.start; });
        return list;
    }

    /** Selected track items of a type ("video" | "audio" | "any"). */
    function selectedEntries(seq, want) {
        var out = [];
        var sel = toArray(seq.getSelection());
        for (var i = 0; i < sel.length; i++) {
            var e = locate(seq, sel[i]);
            if (!e) { continue; }
            if (want !== "any" && e.type !== want) { continue; }
            out.push(e);
        }
        return sortEntries(out);
    }

    function clipAt(seq, type, trackIdx, ticks) {
        var tracks = tracksOf(seq, type);
        if (trackIdx >= tracks.numTracks) { return null; }
        var clips = tracks[trackIdx].clips;
        for (var c = 0; c < clips.numItems; c++) {
            var s = ticksOf(clips[c].start);
            var e = ticksOf(clips[c].end);
            if (ticks >= s && ticks < e) { return entryFor(type, trackIdx, c, clips[c]); }
        }
        return null;
    }

    /** Clip whose start sits (within half a frame) on `ticks`. */
    function clipStartingAt(seq, type, trackIdx, ticks) {
        var tracks = tracksOf(seq, type);
        if (trackIdx >= tracks.numTracks) { return null; }
        var tol = frameTicks(seq) / 2;
        var clips = tracks[trackIdx].clips;
        for (var c = 0; c < clips.numItems; c++) {
            if (Math.abs(ticksOf(clips[c].start) - ticks) <= tol) { return entryFor(type, trackIdx, c, clips[c]); }
        }
        return null;
    }

    function overlap(aStart, aEnd, bStart, bEnd) {
        var s = aStart > bStart ? aStart : bStart;
        var e = aEnd < bEnd ? aEnd : bEnd;
        return e - s;
    }

    /** Best-overlapping clip (>= 50% of the shorter clip) on a range of tracks, nearest track first. */
    function bestOverlap(seq, fromTrack, toTrack, start, end, exclude) {
        var step = fromTrack <= toTrack ? 1 : -1;
        var tracks = seq.videoTracks;
        for (var t = fromTrack; step > 0 ? t <= toTrack : t >= toTrack; t += step) {
            if (t < 0 || t >= tracks.numTracks) { continue; }
            var best = null;
            var bestAmount = 0;
            var clips = tracks[t].clips;
            for (var c = 0; c < clips.numItems; c++) {
                if (exclude && sameItem(clips[c], exclude)) { continue; }
                if (isInspection(clips[c])) { continue; } // never pair with PQA Inspect / adjustment layers
                var cs = ticksOf(clips[c].start);
                var ce = ticksOf(clips[c].end);
                var amount = overlap(start, end, cs, ce);
                // Pair only clips that overlap by at least half of the shorter one.
                var shorter = (ce - cs) < (end - start) ? (ce - cs) : (end - start);
                if (amount < shorter * 0.5) { continue; }
                if (amount > bestAmount) { best = entryFor("video", t, c, clips[c]); bestAmount = amount; }
            }
            if (best) { return best; }
        }
        return null;
    }

    function isTargeted(track) {
        try { return typeof track.isTargeted === "function" ? track.isTargeted() : false; } catch (e) { return false; }
    }

    /** Clips under the playhead: topmost targeted (or topmost) video track; every targeted (or every) audio track. */
    function playheadEntries(seq, want) {
        var pos = ticksOf(seq.getPlayerPosition());
        var tracks = tracksOf(seq, want);
        var out = [];
        var anyTargeted = false;
        var t;
        for (t = 0; t < tracks.numTracks; t++) { if (isTargeted(tracks[t])) { anyTargeted = true; } }
        if (want === "video") {
            for (t = tracks.numTracks - 1; t >= 0; t--) {
                if (anyTargeted && !isTargeted(tracks[t])) { continue; }
                var hit = clipAt(seq, "video", t, pos);
                if (hit) { out.push(hit); break; }
            }
        } else {
            for (t = 0; t < tracks.numTracks; t++) {
                if (anyTargeted && !isTargeted(tracks[t])) { continue; }
                var a = clipAt(seq, "audio", t, pos);
                if (a) { out.push(a); }
            }
        }
        return out;
    }

    function resolveTargets(seq, want, fallbackPlayhead) {
        var list = selectedEntries(seq, want);
        if (list.length === 0 && fallbackPlayhead !== false) { list = playheadEntries(seq, want); }
        if (list.length === 0) {
            throw PQAError("NO_TARGET", "Select one or more " + want + " clips in the Timeline (or park the playhead over one).");
        }
        return list;
    }

    function refetch(seq, entry) {
        var tracks = tracksOf(seq, entry.type);
        if (entry.track >= tracks.numTracks) { return null; }
        var clips = tracks[entry.track].clips;
        for (var c = 0; c < clips.numItems; c++) {
            if (Math.abs(ticksOf(clips[c].start) - entry.start) < 1) { return entryFor(entry.type, entry.track, c, clips[c]); }
        }
        return null;
    }

    /* ------------------------------------------------------------------ */
    /* QE DOM                                                              */
    /* ------------------------------------------------------------------ */

    function qeSequence() {
        app.enableQE();
        var qs = qe.project.getActiveSequence();
        if (!qs) { throw PQAError("NO_SEQUENCE", "QE DOM could not access the active sequence."); }
        return qs;
    }

    function qeTicks(t) {
        if (!t) { return null; }
        if (t.ticks !== undefined) { return parseFloat(t.ticks); }
        if (t.secs !== undefined) { return parseFloat(t.secs) * TPS; }
        return null;
    }

    function qeItemFor(qs, entry) {
        var track = entry.type === "audio" ? qs.getAudioTrackAt(entry.track) : qs.getVideoTrackAt(entry.track);
        if (!track) { return null; }
        var byName = null;
        var tol = TPS / 1000;
        for (var i = 0; i < track.numItems; i++) {
            var q = track.getItemAt(i);
            if (!q || q.type === "Empty") { continue; }
            var s = qeTicks(q.start);
            if (s !== null && Math.abs(s - entry.start) < tol) { return q; }
            if (s === null && q.name === entry.item.name) { byName = byName === null ? q : false; }
        }
        return byName;
    }

    var QE_GETTER = {
        "video-effect": "getVideoEffectByName",
        "audio-effect": "getAudioEffectByName",
        "video-transition": "getVideoTransitionByName",
        "audio-transition": "getAudioTransitionByName"
    };

    /** Resolve a QE effect/transition object: prefer the locale-independent identifier. */
    function findQE(kind, name, matchName) {
        var getter = QE_GETTER[kind];
        if (!getter) { throw PQAError("BAD_KIND", "Unknown item kind: " + kind); }
        var r = null;
        if (matchName) {
            try { r = qe.project[getter](matchName, true); } catch (e1) { r = null; }
        }
        if (!r && name) {
            try { r = qe.project[getter](name); } catch (e2) { r = null; }
        }
        return r || null;
    }

    function ensureVideoTracks(seq, count) {
        var have = seq.videoTracks.numTracks;
        if (have >= count) { return; }
        var qs = qeSequence();
        qs.addTracks(count - have, have, 0);
        if (app.project.activeSequence.videoTracks.numTracks < count) {
            throw PQAError("TRACKS", "Could not add video tracks (need V" + count + ").");
        }
    }

    function timecodeFromFrames(frames, fps) {
        var f = Math.round(frames);
        var r = Math.round(fps);
        function pad(n) { return n < 10 ? "0" + n : String(n); }
        var hh = Math.floor(f / (r * 3600));
        var mm = Math.floor(f / (r * 60)) % 60;
        var ss = Math.floor(f / r) % 60;
        var ff = f % r;
        return pad(hh) + ":" + pad(mm) + ":" + pad(ss) + ":" + pad(ff);
    }

    function addTransition(qi, fx, p, seq, atStart) {
        var fps = TPS / frameTicks(seq);
        var dur = timecodeFromFrames(p.transitionFrames || 24, fps);
        try {
            qi.addTransition(fx, atStart, dur, "00:00:00:00", 0.5, false, true);
        } catch (e) {
            // No neighbour on that side -> single-sided transition.
            qi.addTransition(fx, atStart, dur, "00:00:00:00", atStart ? 0 : 1, true, true);
        }
    }

    /* ------------------------------------------------------------------ */
    /* Components / params                                                 */
    /* ------------------------------------------------------------------ */

    function findComponent(item, matchName, displayName, lastMatch) {
        var comps = item.components;
        var found = null;
        for (var i = 0; i < comps.numItems; i++) {
            var c = comps[i];
            if (matchName && c.matchName ? c.matchName === matchName : displayName && c.displayName === displayName) {
                found = c;
                if (!lastMatch) { return c; }
            }
        }
        return found;
    }

    function findParam(component, pattern, fallbackIndex) {
        var props = component.properties;
        for (var i = 0; i < props.numItems; i++) {
            if (pattern.test(props[i].displayName)) { return props[i]; }
        }
        if (fallbackIndex !== undefined && fallbackIndex !== null && fallbackIndex < props.numItems) { return props[fallbackIndex]; }
        return null;
    }

    function setParamValue(prop, value) {
        if (typeof prop.isTimeVarying === "function" && prop.isTimeVarying()) {
            throw PQAError("KEYFRAMES", "Cannot change an animated parameter without removing its keyframes.");
        }
        if (prop.setValue(value, true) === false) { throw PQAError("WRITE_FAILED", "Premiere rejected the parameter change."); }
    }

    function opacityComponent(item) {
        return findComponent(item, MATCH_OPACITY, "Opacity");
    }

    function blendParam(item) {
        var c = opacityComponent(item);
        if (!c) { throw PQAError("NO_OPACITY", "Clip has no Opacity component (is it a video clip?)."); }
        var p = findParam(c, /blend/i, 1);
        if (!p) { throw PQAError("NO_BLEND", "Opacity component has no Blend Mode parameter."); }
        return p;
    }

    function getBlend(item) { return blendParam(item).getValue(); }

    function setBlend(item, value) {
        var param = blendParam(item);
        if (param.getValue() !== value) { setParamValue(param, value); }
    }

    function isNumberArray(v) {
        if (!(v instanceof Array) || v.length === 0) { return false; }
        for (var i = 0; i < v.length; i++) { if (typeof v[i] !== "number") { return false; } }
        return true;
    }

    var INTRINSIC_VIDEO = ["AE.ADBE Opacity", "AE.ADBE Motion", "AE.ADBE Time Remapping"];
    var INTRINSIC_NAMES = ["Opacity", "Motion", "Time Remapping", "Volume", "Channel Volume", "Panner"];

    function isIntrinsic(c, type, index) {
        if (inArray(INTRINSIC_VIDEO, c.matchName)) { return true; }
        if (type === "audio" && index < 3 && inArray(INTRINSIC_NAMES, c.displayName)) { return true; }
        if (type === "video" && index < 2 && inArray(INTRINSIC_NAMES, c.displayName)) { return true; }
        return false;
    }

    /* ------------------------------------------------------------------ */
    /* Project items                                                       */
    /* ------------------------------------------------------------------ */

    function walkProject(item, visit, depth) {
        if (!item || depth > 12) { return null; }
        var kids = item.children;
        if (!kids) { return null; }
        for (var i = 0; i < kids.numItems; i++) {
            var k = kids[i];
            if (visit(k)) { return k; }
            if (k.type === 2) { // ProjectItemType.BIN
                var hit = walkProject(k, visit, depth + 1);
                if (hit) { return hit; }
            }
        }
        return null;
    }

    function isAdjustmentItem(pi) {
        try { if (typeof pi.isAdjustmentLayer === "function" && pi.isAdjustmentLayer()) { return true; } } catch (e) { /* older builds */ }
        return /adjustment layer|einstellungsebene|calque d.?effets|\uC870\uC815 \uB808\uC774\uC5B4|\u8ABF\u6574\u30EC\u30A4\u30E4\u30FC/i.test(pi.name);
    }

    /** PQA's own inspection layer, or any adjustment-layer clip: never an original or a VFX clip. */
    function isInspection(item) {
        if (!item) { return false; }
        if (item.name === INSPECT_NAME) { return true; }
        try { return item.projectItem ? isAdjustmentItem(item.projectItem) : false; } catch (e) { return false; }
    }

    function withoutInspection(entries) {
        var out = [];
        for (var i = 0; i < entries.length; i++) { if (!isInspection(entries[i].item)) { out.push(entries[i]); } }
        return out;
    }

    function findAdjustmentItem(preferredName) {
        var root = app.project.rootItem;
        if (preferredName) {
            var named = walkProject(root, function (pi) { return pi.type !== 2 && pi.name === preferredName; }, 0);
            if (named) { return named; }
        }
        return walkProject(root, function (pi) { return pi.type !== 2 && isAdjustmentItem(pi); }, 0);
    }

    function isFootage(pi) {
        if (!pi || pi.type === 2 || pi.type === 3) { return false; }
        try { if (typeof pi.isSequence === "function" && pi.isSequence()) { return false; } } catch (e) { /* ignore */ }
        return true;
    }

    function projectSelection() {
        try {
            var sel = toArray(app.getCurrentProjectViewSelection());
            for (var i = 0; i < sel.length; i++) { if (isFootage(sel[i])) { return sel[i]; } }
        } catch (e) { /* API missing on old builds */ }
        return null;
    }

    function setEnd(item, endTicks) {
        try { item.end = makeTime(endTicks); return; } catch (e) { /* try seconds */ }
        try { item.end = endTicks / TPS; } catch (e2) { /* leave as is */ }
    }

    /** Overwrite a project item onto a video track at `startTicks`, trimmed to end at `endTicks`. */
    function placeClip(seq, trackIdx, pi, startTicks, endTicks) {
        // overwriteClip inserts the entire source *before* the end trim.
        var end = Infinity;
        if (typeof pi.getOutPoint === "function" && typeof pi.getInPoint === "function") {
            var duration = ticksOf(pi.getOutPoint(1)) - ticksOf(pi.getInPoint(1));
            if (duration > 0) { end = startTicks + duration; }
        }
        requireRoom(seq, trackIdx, startTicks, end, null);
        if (seq.videoTracks[trackIdx].overwriteClip(pi, startTicks / TPS) === false) { return null; }
        var placed = clipStartingAt(app.project.activeSequence, "video", trackIdx, startTicks);
        if (placed && endTicks && placed.end > endTicks + 1) {
            setEnd(placed.item, endTicks);
            placed = clipStartingAt(app.project.activeSequence, "video", trackIdx, startTicks);
        }
        return placed;
    }

    function requireRoom(seq, track, start, end, exclude) {
        var clips = seq.videoTracks[track].clips;
        for (var i = 0; i < clips.numItems; i++) {
            if (exclude && sameItem(clips[i], exclude)) { continue; }
            if (overlap(start, end, ticksOf(clips[i].start), ticksOf(clips[i].end)) > 0) {
                throw PQAError("TRACK_BUSY", "Clear space on V" + (track + 1) + " before aligning the VFX clip.");
            }
        }
    }

    function firstFreeTrack(seq, fromTrack, start, end) {
        var tracks = seq.videoTracks;
        for (var t = fromTrack; t < tracks.numTracks; t++) {
            var clips = tracks[t].clips;
            var busy = false;
            for (var c = 0; c < clips.numItems; c++) {
                if (overlap(start, end, ticksOf(clips[c].start), ticksOf(clips[c].end)) > 0) { busy = true; break; }
            }
            if (!busy) { return t; }
        }
        return tracks.numTracks;
    }

    /* ------------------------------------------------------------------ */
    /* Commands: context                                                   */
    /* ------------------------------------------------------------------ */

    function describe(e) {
        return {
            name: e.item.name,
            type: e.type,
            track: e.track,
            startSeconds: e.start / TPS,
            endSeconds: e.end / TPS
        };
    }

    function cmdPing() {
        return { host: "PPRO", version: VERSION, appVersion: String(app.version), qe: typeof qe !== "undefined" };
    }

    function cmdGetContext() {
        var proj = app.project;
        var seq = proj ? proj.activeSequence : null;
        var res = {
            appVersion: String(app.version),
            projectName: proj ? String(proj.name) : "",
            sequence: null,
            selection: [],
            playheadSeconds: 0,
            diff: null
        };
        if (!seq) { return res; }
        res.sequence = {
            id: String(seq.sequenceID),
            name: String(seq.name),
            videoTracks: seq.videoTracks.numTracks,
            audioTracks: seq.audioTracks.numTracks,
            fps: Math.round((TPS / frameTicks(seq)) * 1000) / 1000
        };
        res.playheadSeconds = ticksOf(seq.getPlayerPosition()) / TPS;
        var sel = selectedEntries(seq, "any");
        for (var i = 0; i < sel.length; i++) { res.selection.push(describe(sel[i])); }
        res.diff = diffSummary(seq);
        return res;
    }

    function cmdListInstalled() {
        app.enableQE();
        var p = qe.project;
        function list(fn) {
            try { return typeof p[fn] === "function" ? toArray(p[fn]()) : []; } catch (e) { return []; }
        }
        return {
            videoEffects: list("getVideoEffectList"),
            audioEffects: list("getAudioEffectList"),
            videoTransitions: list("getVideoTransitionList"),
            audioTransitions: list("getAudioTransitionList")
        };
    }

    /* ------------------------------------------------------------------ */
    /* Commands: apply                                                     */
    /* ------------------------------------------------------------------ */

    function mediaFor(kind) { return kind === "audio-effect" || kind === "audio-transition" ? "audio" : "video"; }

    function applyOne(seq, qs, kind, fx, entry, p) {
        var qi = qeItemFor(qs, entry);
        if (!qi) { return false; }
        if (kind === "video-effect") { return qi.addVideoEffect(fx) !== false; }
        else if (kind === "audio-effect") { return qi.addAudioEffect(fx) !== false; }
        else {
            var where = p.placement || "end";
            if (where === "start" || where === "both") { addTransition(qi, fx, p, seq, true); }
            if (where === "end" || where === "both") { addTransition(qi, fx, p, seq, false); }
        }
        return true;
    }

    /** payload: { kind, name, matchName, placement?, transitionFrames?, fallbackPlayhead? } */
    function cmdApply(p) {
        if (!p || !p.kind || !p.name) { throw PQAError("BAD_PAYLOAD", "apply needs { kind, name }."); }
        var seq = activeSeq();
        var targets = resolveTargets(seq, mediaFor(p.kind), p.fallbackPlayhead);
        var qs = qeSequence();
        var fx = findQE(p.kind, p.name, p.matchName);
        if (!fx) { throw PQAError("NOT_FOUND", "\"" + p.name + "\" is not available in this Premiere installation (try Sync Installed Effects)."); }
        var applied = [];
        var failed = [];
        for (var i = 0; i < targets.length; i++) {
            try {
                if (applyOne(seq, qs, p.kind, fx, targets[i], p)) { applied.push(targets[i].item.name); }
                else { failed.push(targets[i].item.name); }
            } catch (e) { failed.push(targets[i].item.name); }
        }
        if (applied.length === 0) { throw PQAError("APPLY_FAILED", "Could not apply \"" + p.name + "\" to the selected clips."); }
        return { name: p.name, kind: p.kind, applied: applied.length, failed: failed, targets: applied };
    }

    /** payload: { name, effects: [{ kind, name, matchName, params: [{ name, value }] }], fallbackPlayhead? } */
    function cmdApplyPreset(p) {
        if (!p || !p.effects || p.effects.length === 0) { throw PQAError("EMPTY_PRESET", "This preset slot is empty."); }
        var seq = activeSeq();
        var qs = qeSequence();
        var applied = 0;
        var missing = [];
        var touched = [];
        for (var i = 0; i < p.effects.length; i++) {
            var fxDef = p.effects[i];
            var fx = findQE(fxDef.kind, fxDef.name, fxDef.matchName);
            if (!fx) { missing.push(fxDef.name); continue; }
            var targets = resolveTargets(seq, mediaFor(fxDef.kind), p.fallbackPlayhead);
            for (var t = 0; t < targets.length; t++) {
                if (!applyOne(seq, qs, fxDef.kind, fx, targets[t], p)) { continue; }
                applied++;
                if (!inArray(touched, targets[t].item.name)) { touched.push(targets[t].item.name); }
                var fresh = refetch(app.project.activeSequence, targets[t]);
                var comp = fresh ? findComponent(fresh.item, fxDef.matchName, fxDef.name, true) : null;
                if (!comp || !fxDef.params) { continue; }
                for (var k = 0; k < fxDef.params.length; k++) {
                    var def = fxDef.params[k];
                    var props = comp.properties;
                    for (var j = 0; j < props.numItems; j++) {
                        if (props[j].displayName === def.name) {
                            try { setParamValue(props[j], def.value); } catch (e) { /* read-only param */ }
                            break;
                        }
                    }
                }
            }
        }
        if (applied === 0) { throw PQAError("APPLY_FAILED", "Nothing from preset \"" + (p.name || "") + "\" could be applied."); }
        return { name: p.name || "Preset", applied: applied, missing: missing, targets: touched };
    }

    /** Read the effect stack (non-intrinsic components + scalar params) of the first selected clip. */
    function cmdCapturePreset() {
        var seq = activeSeq();
        var sel = selectedEntries(seq, "any");
        if (sel.length === 0) { throw PQAError("NO_TARGET", "Select a clip whose effects you want to capture."); }
        var entry = sel[0];
        for (var s = 0; s < sel.length; s++) { if (sel[s].type === "video") { entry = sel[s]; break; } }
        var comps = entry.item.components;
        var effects = [];
        for (var i = 0; i < comps.numItems; i++) {
            var c = comps[i];
            if (isIntrinsic(c, entry.type, i)) { continue; }
            var params = [];
            for (var j = 0; j < c.properties.numItems; j++) {
                var prop = c.properties[j];
                var v;
                try { v = prop.getValue(); } catch (e) { continue; }
                if (typeof v === "number" || typeof v === "boolean" || isNumberArray(v)) {
                    params.push({ name: String(prop.displayName), value: v });
                }
            }
            effects.push({
                kind: entry.type === "audio" ? "audio-effect" : "video-effect",
                name: String(c.displayName),
                matchName: String(c.matchName),
                params: params
            });
        }
        if (effects.length === 0) { throw PQAError("NO_EFFECTS", "\"" + entry.item.name + "\" has no effects to capture."); }
        return { clipName: String(entry.item.name), effects: effects };
    }

    /* ------------------------------------------------------------------ */
    /* VFX Difference Checker                                              */
    /* ------------------------------------------------------------------ */

    function loadState(seq) { return G.PQA_DIFF[String(seq.sequenceID)] || null; }

    function saveState(seq, st) { G.PQA_DIFF[String(seq.sequenceID)] = st; }

    function clearState(seq) { G.PQA_DIFF[String(seq.sequenceID)] = null; }

    function requireState(seq) {
        var st = loadState(seq);
        if (!st) { throw PQAError("NO_DIFF", "Run the Difference Check first."); }
        return st;
    }

    function matchesClip(entry, saved) {
        if (!entry) { return false; }
        return saved.nodeId ? entry.item.nodeId === saved.nodeId : entry.item.name === saved.name;
    }

    function vfxEntryOf(seq, st) {
        var e = clipStartingAt(seq, "video", st.vfx.track, st.vfx.start);
        if (!matchesClip(e, st.vfx) || isInspection(e.item)) { e = null; }
        if (!e) { throw PQAError("VFX_MISSING", "The VFX clip is no longer at V" + (st.vfx.track + 1) + " - run the check again."); }
        return e;
    }

    function diffSummary(seq) {
        var st = loadState(seq);
        if (!st) { return null; }
        var live = clipStartingAt(seq, "video", st.vfx.track, st.vfx.start);
        if (matchesClip(live, st.vfx) && st.differenceValue !== undefined) {
            st.blend = getBlend(live.item) === st.differenceValue ? "difference" : "normal";
        }
        return {
            original: st.original,
            vfx: st.vfx,
            blend: st.blend,
            contrast: st.contrast,
            compare: st.compare,
            comparePosition: st.comparePosition,
            alignedFrom: st.alignedFrom
        };
    }

    /**
     * Work out which clip is the original plate and which is the VFX version.
     *  * 2+ selected video clips -> lowest track (then earliest) is the original, the top-most is the VFX.
     *  * 1 selected clip above V1 -> it is the VFX; the original is the best-overlapping clip below it.
     *  * 1 selected clip on V1   -> it is the original; VFX = overlapping clip above, else the
     *                              footage selected in the Project panel.
     *  * nothing selected         -> clips under the playhead.
     */
    function resolvePair(seq) {
        var sel = withoutInspection(selectedEntries(seq, "video"));
        var pos;
        if (sel.length >= 2) {
            var top = sel[0];
            for (var i = 1; i < sel.length; i++) {
                if (sel[i].track > top.track || (sel[i].track === top.track && sel[i].start > top.start)) { top = sel[i]; }
            }
            var low = sel[0] === top ? sel[1] : sel[0];
            return { original: low, vfx: top, media: null };
        }
        if (sel.length === 1) {
            var s = sel[0];
            if (s.track > 0) {
                var below = bestOverlap(seq, s.track - 1, 0, s.start, s.end, s.item);
                if (!below) { throw PQAError("NO_ORIGINAL", "No original clip found under \"" + s.item.name + "\"."); }
                return { original: below, vfx: s, media: null };
            }
            var above = bestOverlap(seq, s.track + 1, seq.videoTracks.numTracks - 1, s.start, s.end, s.item);
            if (above) { return { original: s, vfx: above, media: null }; }
            var media = projectSelection();
            if (media && (!s.item.projectItem || media.nodeId !== s.item.projectItem.nodeId)) {
                return { original: s, vfx: null, media: media };
            }
            throw PQAError("NO_VFX", "Select the VFX clip too - or select its footage in the Project panel.");
        }
        pos = ticksOf(seq.getPlayerPosition());
        var orig = clipAt(seq, "video", 0, pos);
        if (orig && isInspection(orig.item)) { orig = null; }
        if (!orig) { throw PQAError("NO_TARGET", "Select the VFX clip (or the original on V1) in the Timeline."); }
        var vfx = bestOverlap(seq, seq.videoTracks.numTracks - 1, 1, orig.start, orig.end, orig.item);
        if (vfx) { return { original: orig, vfx: vfx, media: null }; }
        var m = projectSelection();
        if (m) { return { original: orig, vfx: null, media: m }; }
        throw PQAError("NO_VFX", "No VFX clip found above \"" + orig.item.name + "\".");
    }

    /** The original + VFX clips of the saved session, if both are still where we left them. */
    function trackedPair(seq, st) {
        if (!st) { return null; }
        var o = clipStartingAt(seq, "video", st.original.track, st.original.start);
        var v = clipStartingAt(seq, "video", st.vfx.track, st.vfx.start);
        if (!matchesClip(o, st.original) || !matchesClip(v, st.vfx) || isInspection(o.item) || isInspection(v.item)) { return null; }
        return { original: o, vfx: v, media: null };
    }

    /** True when the user's selection (ignoring inspection layers) is empty or only holds the tracked pair. */
    function selectionIsTrackedPair(seq, pair) {
        var sel = withoutInspection(selectedEntries(seq, "video"));
        for (var i = 0; i < sel.length; i++) {
            if (!sameItem(sel[i].item, pair.original.item) && !sameItem(sel[i].item, pair.vfx.item)) { return false; }
        }
        return true;
    }

    /** Undo a session: previous blend, crop cleared, inspection layer removed, state forgotten. */
    function restoreSession(seq, st, normal, blendValue) {
        var restored = [];
        var removed = false;
        var e = clipStartingAt(seq, "video", st.vfx.track, st.vfx.start);
        if (matchesClip(e, st.vfx) && !isInspection(e.item)) {
            var back = st.prevBlend;
            if (back === undefined || back === null || back === blendValue) { back = normal; }
            setBlend(e.item, back);
            restoreCrop(e.item, st);
            restored.push(e.item.name);
        }
        if (st.contrast) {
            var c = clipStartingAt(seq, "video", st.contrast.track, st.original.start);
            if (matchesClip(c, st.contrast) && isInspection(c.item)) { c.item.remove(false, true); removed = true; }
        }
        clearState(seq);
        return { restored: restored, removedInspection: removed };
    }

    /**
     * payload: { blendValue, normalValue }
     * Re-running while a session is active re-uses the tracked original/VFX pair (B-1: the
     * PQA Inspect layer on V3 must never be mistaken for the VFX clip). Starting a check on a
     * different pair restores the previous session first so nothing is left orphaned.
     */
    function cmdDiffRun(p) {
        var seq = activeSeq();
        var blendValue = p && p.blendValue !== undefined ? p.blendValue : 23;
        var normalValue = p && p.normalValue !== undefined ? p.normalValue : 0;
        var prevState = loadState(seq);
        var tracked = trackedPair(seq, prevState);
        if (tracked && selectionIsTrackedPair(seq, tracked)) {
            setBlend(tracked.vfx.item, blendValue);
            prevState.blend = "difference";
            prevState.differenceValue = blendValue;
            prevState.alignedFrom = null;
            saveState(seq, prevState);
            return diffSummary(seq);
        }
        var pair = resolvePair(seq);
        if (prevState) { restoreSession(seq, prevState, normalValue, blendValue); }
        var orig = pair.original;
        var target = orig.track + 1;
        var alignedFrom = null;
        var vfx = null;

        if (pair.vfx) {
            // Move the actual edit. Rebuilding it from projectItem would discard
            // effects, keyframes and speed changes, and alter source marks.
            vfx = pair.vfx;
            if (vfx.track < target) { throw PQAError("BAD_PAIR", "Place the VFX on a track above the original."); }
            for (var t = target; t < vfx.track; t++) { requireRoom(seq, t, orig.start, orig.end, null); }
            target = vfx.track;
            if (Math.abs(vfx.start - orig.start) > frameTicks(seq) / 2) {
                requireRoom(seq, target, orig.start, orig.start + vfx.end - vfx.start, vfx.item);
                alignedFrom = { track: target, startSeconds: vfx.start / TPS };
                var id = vfx.item.nodeId;
                if (typeof vfx.item.move !== "function") { throw PQAError("ALIGN_FAILED", "Align the VFX clip manually in this Premiere version."); }
                vfx.item.move(makeTime(orig.start - vfx.start));
                vfx = clipStartingAt(app.project.activeSequence, "video", target, orig.start);
                if (!vfx || (id && vfx.item.nodeId !== id)) { throw PQAError("ALIGN_FAILED", "Check the VFX position and track lock."); }
                if (vfx.end > orig.end) { setEnd(vfx.item, orig.end); vfx.end = ticksOf(vfx.item.end); }
            }
        } else {
            if (!pair.media) { throw PQAError("NO_MEDIA", "The VFX clip has no project item."); }
            alignedFrom = { track: -1, startSeconds: 0 };
            ensureVideoTracks(seq, target + 1);
            seq = app.project.activeSequence;
            vfx = placeClip(seq, target, pair.media, orig.start, orig.end);
            if (!vfx) { throw PQAError("ALIGN_FAILED", "Could not place the VFX clip on V" + (target + 1) + "."); }
        }

        var prev = getBlend(vfx.item);
        setBlend(vfx.item, blendValue);
        var st = {
            original: { nodeId: orig.item.nodeId, name: String(orig.item.name), track: orig.track, start: orig.start, end: orig.end },
            vfx: { nodeId: vfx.item.nodeId, name: String(vfx.item.name), track: vfx.track, start: vfx.start, end: vfx.end },
            prevBlend: prev === blendValue ? normalValue : prev,
            differenceValue: blendValue,
            blend: "difference",
            contrast: null,
            compare: "off",
            comparePosition: 50,
            alignedFrom: alignedFrom
        };
        saveState(seq, st);
        log("Difference check: " + st.vfx.name + " over " + st.original.name);
        return diffSummary(seq);
    }

    /** payload: { mode: "difference" | "normal" | "toggle", blendValue, normalValue } */
    function cmdDiffBlend(p) {
        var seq = activeSeq();
        var st = requireState(seq);
        var e = vfxEntryOf(seq, st);
        var difference = p.blendValue !== undefined ? p.blendValue : 23;
        var mode = p.mode === "toggle" ? (getBlend(e.item) === difference ? "normal" : "difference") : p.mode;
        setBlend(e.item, mode === "difference" ? difference : (p.normalValue || 0));
        st.differenceValue = difference;
        st.blend = mode;
        saveState(seq, st);
        return diffSummary(seq);
    }

    var LEVEL_GAIN = { low: 4, medium: 8, high: 16 };

    function applyInspectionLook(seq, entry, level) {
        var gain = LEVEL_GAIN[level] || 8;
        var lv = findComponent(entry.item, MATCH_LEVELS, "Levels");
        if (!lv) {
            var qi = qeItemFor(qeSequence(), entry);
            var fx = findQE("video-effect", "Levels", MATCH_LEVELS);
            if (qi && fx) { qi.addVideoEffect(fx); }
            var fresh = refetch(app.project.activeSequence, entry);
            if (fresh) { entry = fresh; }
            lv = findComponent(entry.item, MATCH_LEVELS, "Levels");
        }
        if (lv) {
            var white = findParam(lv, /white input|input white/i, null);
            if (white) { setParamValue(white, Math.round(255 / gain)); return "levels"; }
        }
        // Fallback: Brightness & Contrast boost.
        var bc = findComponent(entry.item, MATCH_BC, "Brightness & Contrast");
        if (!bc) {
            var q2 = qeItemFor(qeSequence(), entry);
            var fx2 = findQE("video-effect", "Brightness & Contrast", MATCH_BC);
            if (q2 && fx2) { q2.addVideoEffect(fx2); }
            var again = refetch(app.project.activeSequence, entry);
            bc = again ? findComponent(again.item, MATCH_BC, "Brightness & Contrast") : null;
        }
        if (!bc) { throw PQAError("NO_LOOK", "Neither Levels nor Brightness & Contrast could be applied."); }
        var b = findParam(bc, /brightness/i, 0);
        if (b) { setParamValue(b, clamp(gain * 6, 0, 100)); }
        return "brightness-contrast";
    }

    /** payload: { enabled, level: "low"|"medium"|"high", adjustmentName } */
    function cmdDiffContrast(p) {
        var seq = activeSeq();
        var st = requireState(seq);
        var level = p.level || "medium";
        var existing = st.contrast ? clipStartingAt(seq, "video", st.contrast.track, st.original.start) : null;
        if (!matchesClip(existing, st.contrast) || !isInspection(existing.item)) { existing = null; }

        if (!p.enabled) {
            if (existing) { existing.item.remove(false, true); }
            st.contrast = null;
            saveState(seq, st);
            return diffSummary(seq);
        }
        if (existing) {
            var how = applyInspectionLook(seq, existing, level);
            st.contrast = { nodeId: existing.item.nodeId, name: String(existing.item.name), track: existing.track, level: level, look: how };
            saveState(seq, st);
            return diffSummary(seq);
        }
        var adj = findAdjustmentItem(p.adjustmentName);
        if (!adj) {
            throw PQAError("NO_ADJUSTMENT", "No Adjustment Layer in the project. Create one once (File > New > Adjustment Layer) - PRE Quick Apply reuses it.");
        }
        var track = firstFreeTrack(seq, st.vfx.track + 1, st.original.start, Infinity);
        ensureVideoTracks(seq, track + 1);
        seq = app.project.activeSequence;
        var placed = placeClip(seq, track, adj, st.original.start, st.original.end);
        if (!placed) { throw PQAError("ALIGN_FAILED", "Could not place the inspection Adjustment Layer."); }
        try { placed.item.name = INSPECT_NAME; } catch (e) { /* read-only on old builds */ }
        var look;
        try { look = applyInspectionLook(seq, placed, level); }
        catch (failure) { placed.item.remove(false, true); throw failure; }
        st.contrast = { nodeId: placed.item.nodeId, name: String(placed.item.name), track: track, level: level, look: look };
        saveState(seq, st);
        return diffSummary(seq);
    }

    // Split and wipe own only Right. Preserve the other three edges and any
    // changes the editor made after the last write (including Premiere Undo).
    function restoreCrop(item, st) {
        if (!st.crop) { return; }
        var crop = findComponent(item, MATCH_CROP, "Crop");
        var right = crop ? findParam(crop, /^right/i, 2) : null;
        if (right && right.getValue() === st.crop.written) { setParamValue(right, st.crop.previous); }
        st.crop = null;
    }

    /** payload: { mode: "off" | "split" | "wipe", position: 0-100 } - in-sequence comparison view via Crop on the VFX clip. */
    function cmdDiffCompare(p) {
        var seq = activeSeq();
        var st = requireState(seq);
        var e = vfxEntryOf(seq, st);
        var mode = p.mode || "off";
        var crop = findComponent(e.item, MATCH_CROP, "Crop");
        if (mode === "off") {
            restoreCrop(e.item, st);
        } else {
            if (!crop) {
                var qi = qeItemFor(qeSequence(), e);
                var fx = findQE("video-effect", "Crop", MATCH_CROP);
                if (!qi || !fx) { throw PQAError("NO_CROP", "Could not add the Crop effect used for split/wipe view."); }
                qi.addVideoEffect(fx);
                var fresh = refetch(app.project.activeSequence, e);
                crop = fresh ? findComponent(fresh.item, MATCH_CROP, "Crop") : null;
                if (!crop) { throw PQAError("NO_CROP", "Crop effect not found after applying it."); }
            }
            var pos = mode === "split" ? 50 : clamp(p.position === undefined ? 50 : p.position, 0, 100);
            var right = findParam(crop, /^right/i, 2);
            if (!right) { throw PQAError("NO_CROP", "Missing Right parameter on Crop."); }
            var current = right.getValue();
            var previous = st.crop && current === st.crop.written ? st.crop.previous : current;
            setParamValue(right, 100 - pos);
            st.crop = { previous: previous, written: 100 - pos };
            st.comparePosition = pos;
        }
        st.compare = mode;
        saveState(seq, st);
        return diffSummary(seq);
    }

    /** payload: { normalValue, blendValue } - Normal blend, remove crop + inspection layer, forget state. */
    function cmdDiffRestore(p) {
        var seq = activeSeq();
        var st = loadState(seq);
        var normal = p && p.normalValue !== undefined ? p.normalValue : 0;
        var restored = [];
        if (!st) {
            // No session state (e.g. Premiere restarted): restore the selected clips above V1.
            var sel = selectedEntries(seq, "video");
            for (var i = 0; i < sel.length; i++) {
                if (sel[i].track === 0 || isInspection(sel[i].item)) { continue; }
                if (getBlend(sel[i].item) !== (p && p.blendValue !== undefined ? p.blendValue : 23)) { continue; }
                setBlend(sel[i].item, normal);
                restored.push(sel[i].item.name);
            }
            if (restored.length === 0) { throw PQAError("NO_DIFF", "Nothing to restore - no active difference check and no clip above V1 selected."); }
            return { restored: restored, removedInspection: false };
        }
        return restoreSession(seq, st, normal, p ? p.blendValue : undefined);
    }

    function cmdDiffState() {
        var seq = app.project ? app.project.activeSequence : null;
        return seq ? diffSummary(seq) : null;
    }

    /* ------------------------------------------------------------------ */
    /* Dispatcher                                                          */
    /* ------------------------------------------------------------------ */

    var HANDLERS = {
        ping: cmdPing,
        getContext: cmdGetContext,
        listInstalled: cmdListInstalled,
        apply: cmdApply,
        applyPreset: cmdApplyPreset,
        capturePreset: cmdCapturePreset,
        diffRun: cmdDiffRun,
        diffBlend: cmdDiffBlend,
        diffContrast: cmdDiffContrast,
        diffCompare: cmdDiffCompare,
        diffRestore: cmdDiffRestore,
        diffState: cmdDiffState
    };

    function dispatch(command, payload) {
        try {
            if (!HANDLERS.hasOwnProperty(command)) {
                return stringify({ ok: false, error: "Unknown command: " + command, code: "UNKNOWN_COMMAND" });
            }
            var data = HANDLERS[command](parse(payload));
            return stringify({ ok: true, data: data === undefined ? null : data });
        } catch (e) {
            var msg = e && e.message ? e.message : String(e);
            if (!(e && e.pqaCode)) { log(command + " failed: " + msg, "error"); }
            return stringify({ ok: false, error: msg, code: (e && e.pqaCode) ? e.pqaCode : "HOST_ERROR" });
        }
    }

    return {
        version: VERSION,
        dispatch: dispatch,
        stringify: stringify,
        parse: parse
    };
}());
