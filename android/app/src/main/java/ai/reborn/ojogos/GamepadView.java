package ai.reborn.ojogos;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.HashMap;
import java.util.Map;

/**
 * Controles virtuais sobre o jogo.
 *
 * O jogo roda dentro de um iframe de outra origem (html5.gamedistribution.com), então
 * JavaScript não consegue simular teclas nele. Aqui os botões injetam KeyEvent nativos
 * no WebView do jogo (o mesmo caminho de um teclado físico), o que chega como keydown
 * e keyup confiáveis no documento que estiver em foco — inclusive no iframe.
 */
public class GamepadView extends FrameLayout {

    /** Quem recebe as teclas (a Activity repassa para o WebView do jogo). */
    public interface Sink {
        void key(int action, int keyCode);
    }

    public static final int PRESET_ARROWS = 0;
    public static final int PRESET_WASD = 1;
    public static final int PRESET_DPAD = 2;

    private static final String[] PRESET_NAMES = { "Setas", "WASD", "Só direcional" };

    private final Sink sink;
    private final TouchPad dpad;
    private final LinearLayout actions;
    private final LinearLayout actionRow;
    private final View settingsSheet;
    private final Map<String, TextView> presetChips = new HashMap<>();

    private int preset = PRESET_ARROWS;
    private boolean controlsHidden;

    public GamepadView(Context context, Sink sink) {
        super(context);
        this.sink = sink;
        setClipChildren(false);
        setClipToPadding(false);
        setClickable(false);
        setFocusable(false);

        dpad = new TouchPad(context);
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(dp(176), dp(176));
        p.gravity = Gravity.BOTTOM | Gravity.START;
        p.leftMargin = dp(10);
        p.bottomMargin = dp(12);
        addView(dpad, p);

        actions = new LinearLayout(context);
        actions.setOrientation(LinearLayout.VERTICAL);
        actions.setGravity(Gravity.END);
        FrameLayout.LayoutParams ap = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        ap.gravity = Gravity.BOTTOM | Gravity.END;
        ap.rightMargin = dp(12);
        ap.bottomMargin = dp(12);
        addView(actions, ap);

        // Linha superior: Y (Shift) e B (Enter)
        actionRow = new LinearLayout(context);
        actionRow.setOrientation(LinearLayout.HORIZONTAL);
        actionRow.setGravity(Gravity.CENTER);
        actions.addView(actionRow);

        // Linha inferior: X (Z) e A (Espaço)
        LinearLayout bottomRow = new LinearLayout(context);
        bottomRow.setOrientation(LinearLayout.HORIZONTAL);
        bottomRow.setGravity(Gravity.CENTER);
        actions.addView(bottomRow);

        bottomRow.addView(button("X", KeyEvent.KEYCODE_Z, 52));
        bottomRow.addView(button("A", KeyEvent.KEYCODE_SPACE, 62));
        actionRow.addView(button("Y", KeyEvent.KEYCODE_SHIFT_LEFT, 52));
        actionRow.addView(button("B", KeyEvent.KEYCODE_ENTER, 52));

        LinearLayout top = new LinearLayout(context);
        top.setOrientation(LinearLayout.HORIZONTAL);
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tp.gravity = Gravity.TOP | Gravity.END;
        tp.topMargin = dp(6);
        tp.rightMargin = dp(6);
        addView(top, tp);
        top.addView(iconButton("\u2699", v -> toggleSettings()));      // ⚙
        top.addView(iconButton("\u2715", v -> onClickExit()));         // ✕

        settingsSheet = buildSettings(context);
        settingsSheet.setVisibility(GONE);
        FrameLayout.LayoutParams sp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sp.gravity = Gravity.CENTER;
        addView(settingsSheet, sp);

        applyPreset(PRESET_ARROWS, false);
    }

    /* ------------------------------------------------------------- contrato */

    private Runnable onExit;
    private Runnable onReload;
    private Runnable onBrowser;

    public void setOnExit(Runnable r) {
        onExit = r;
    }

    public void setOnReload(Runnable r) {
        onReload = r;
    }

    public void setOnBrowser(Runnable r) {
        onBrowser = r;
    }

    private void onClickExit() {
        if (onExit != null) onExit.run();
    }

    public void applyPreset(int which, boolean notify) {
        if (which < 0 || which > 2) which = PRESET_ARROWS;
        preset = which;
        controlsHidden = false;
        boolean keys = which != PRESET_DPAD;
        actions.setVisibility(keys ? VISIBLE : GONE);
        dpad.setVisibility(VISIBLE);
        dpad.setKeys(which == PRESET_WASD
                ? new int[] { KeyEvent.KEYCODE_W, KeyEvent.KEYCODE_D, KeyEvent.KEYCODE_S, KeyEvent.KEYCODE_A }
                : new int[] { KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_RIGHT,
                              KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT });
        TextView chip;
        for (int i = 0; i < PRESET_NAMES.length; i++) {
            chip = presetChips.get(String.valueOf(i));
            if (chip != null) styleChip(chip, i == preset);
        }
        if (notify && getContext() != null) {
            persist();
        }
    }

    public int getPreset() {
        return preset;
    }

    /** Jogos de toque: o direcional fica escondido, mas o ⚙ continua disponível. */
    public void hideControls() {
        controlsHidden = true;
        dpad.setVisibility(GONE);
        actions.setVisibility(GONE);
    }

    public boolean isControlsHidden() {
        return controlsHidden;
    }

    /** Chave usada para guardar a preferência do jogador por jogo. */
    private String prefKey = "pad:default";

    public void bindGame(String slug, int suggestedPreset) {
        prefKey = "pad:" + (slug == null ? "default" : slug);
        android.content.SharedPreferences sp =
                getContext().getSharedPreferences("ojogos", Context.MODE_PRIVATE);
        int stored = sp.getInt(prefKey, -1);
        applyPreset(stored >= 0 ? stored : suggestedPreset, false);
    }

    private void persist() {
        try {
            getContext().getSharedPreferences("ojogos", Context.MODE_PRIVATE)
                    .edit().putInt(prefKey, preset).apply();
        } catch (Throwable ignored) {
        }
    }

    public void toggleSettings() {
        settingsSheet.setVisibility(settingsSheet.getVisibility() == VISIBLE ? GONE : VISIBLE);
        if (settingsSheet.getVisibility() == VISIBLE) {
            settingsSheet.setAlpha(0f);
            settingsSheet.animate().alpha(1f).setDuration(120).start();
        }
    }

    public boolean closeSettings() {
        if (settingsSheet.getVisibility() == VISIBLE) {
            settingsSheet.setVisibility(GONE);
            return true;
        }
        return false;
    }

    /* --------------------------------------------------------------- botões */

    private KeyButton button(String label, int code, int sizeDp) {
        KeyButton b = new KeyButton(getContext(), label, code);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp));
        lp.setMargins(dp(4), dp(4), dp(4), dp(4));
        b.setLayoutParams(lp);
        return b;
    }

    private TextView iconButton(String label, OnClickListener l) {
        TextView t = new TextView(getContext());
        t.setText(label);
        t.setTextSize(16);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0x99202429);
        bg.setCornerRadius(dp(10));
        bg.setStroke(dp(1), 0x66FFFFFF);
        t.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(38), dp(38));
        lp.setMargins(dp(6), 0, 0, 0);
        t.setLayoutParams(lp);
        t.setOnClickListener(l);
        return t;
    }

    /* -------------------------------------------------------- aba de ajustes */

    private View buildSettings(Context ctx) {
        LinearLayout box = new LinearLayout(ctx);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(14), dp(16), dp(14));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xF2181B21);
        bg.setCornerRadius(dp(14));
        bg.setStroke(dp(1), 0x40FFFFFF);
        box.setBackground(bg);

        TextView title = new TextView(ctx);
        title.setText("Controles virtuais");
        title.setTextColor(Color.WHITE);
        title.setTextSize(15);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        box.addView(title);

        TextView sub = new TextView(ctx);
        sub.setText("Layout das teclas enviadas ao jogo");
        sub.setTextColor(0xFFA8ADBA);
        sub.setTextSize(11.5f);
        sub.setPadding(0, dp(2), 0, dp(8));
        box.addView(sub);

        LinearLayout row = new LinearLayout(ctx);
        row.setOrientation(LinearLayout.HORIZONTAL);
        for (int i = 0; i < PRESET_NAMES.length; i++) {
            final int idx = i;
            TextView chip = new TextView(ctx);
            chip.setText(PRESET_NAMES[i]);
            chip.setTextSize(12);
            chip.setTextColor(Color.WHITE);
            chip.setGravity(Gravity.CENTER);
            chip.setPadding(dp(12), dp(8), dp(12), dp(8));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.setMargins(0, 0, dp(8), 0);
            chip.setLayoutParams(lp);
            chip.setOnClickListener(v -> applyPreset(idx, true));
            presetChips.put(String.valueOf(i), chip);
            row.addView(chip);
        }
        box.addView(row);

        TextView keys = new TextView(ctx);
        keys.setText("A = Espaço · B = Enter · X = Z · Y = Shift\nOs botões enviam keydown/keyup reais ao jogo.");
        keys.setTextColor(0xFF9AA3B2);
        keys.setTextSize(10.5f);
        keys.setPadding(0, dp(10), 0, dp(2));
        box.addView(keys);

        LinearLayout tools = new LinearLayout(ctx);
        tools.setOrientation(LinearLayout.HORIZONTAL);
        tools.setPadding(0, dp(10), 0, 0);
        tools.addView(sheetAction("Recarregar", v -> { if (onReload != null) onReload.run(); }));
        tools.addView(sheetAction("Abrir no navegador", v -> { if (onBrowser != null) onBrowser.run(); }));
        box.addView(tools);

        TextView close = new TextView(ctx);
        close.setText("Fechar");
        close.setTextSize(12.5f);
        close.setTextColor(Color.WHITE);
        close.setGravity(Gravity.CENTER);
        close.setPadding(dp(12), dp(9), dp(12), dp(9));
        GradientDrawable cbg = new GradientDrawable();
        cbg.setColor(0xFFD50000);
        cbg.setCornerRadius(dp(10));
        close.setBackground(cbg);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.topMargin = dp(10);
        clp.gravity = Gravity.END;
        close.setLayoutParams(clp);
        close.setOnClickListener(v -> settingsSheet.setVisibility(GONE));
        box.addView(close);

        for (int i = 0; i < PRESET_NAMES.length; i++) styleChip(presetChips.get(String.valueOf(i)), i == preset);
        return box;
    }

    private TextView sheetAction(String label, OnClickListener l) {
        TextView t = new TextView(getContext());
        t.setText(label);
        t.setTextSize(12);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(12), dp(8), dp(12), dp(8));
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(9));
        g.setColor(0x33FFFFFF);
        g.setStroke(dp(1), 0x40FFFFFF);
        t.setBackground(g);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, 0, dp(8), 0);
        t.setLayoutParams(lp);
        t.setOnClickListener(l);
        return t;
    }

    private void styleChip(TextView chip, boolean active) {
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(10));
        g.setColor(active ? 0xFF438AFE : 0x33FFFFFF);
        g.setStroke(dp(1), active ? 0xFF438AFE : 0x40FFFFFF);
        chip.setBackground(g);
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    void dispatch(int action, int keyCode) {
        sink.key(action, keyCode);
    }

    /* ------------------------------------------------------------ D-pad */

    /** Direcional com 4 zonas; deslizar o dedo troca a direção sem soltar a tela. */
    private class TouchPad extends View {
        private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint arrowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint activePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path arrow = new Path();
        private final RectF bounds = new RectF();
        private int[] keys = { KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_RIGHT,
                               KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT };
        private final Map<Integer, Integer> pointerZone = new HashMap<>();
        private final boolean[] pressed = new boolean[4];

        TouchPad(Context c) {
            super(c);
            bgPaint.setColor(0x8C202429);
            arrowPaint.setColor(0xF2FFFFFF);
            arrowPaint.setStyle(Paint.Style.STROKE);
            arrowPaint.setStrokeWidth(dp(2.2f));
            arrowPaint.setStrokeCap(Paint.Cap.ROUND);
            arrowPaint.setStrokeJoin(Paint.Join.ROUND);
            activePaint.setColor(0xFFD50000);
            setClickable(true);
        }

        void setKeys(int[] k) {
            keys = k;
            invalidate();
        }

        private int zoneAt(float x, float y) {
            float cx = getWidth() / 2f;
            float cy = getHeight() / 2f;
            float r = Math.min(cx, cy) * 0.94f;
            float dx = x - cx;
            float dy = y - cy;
            if (Math.hypot(dx, dy) > r) return -1;
            if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
            return dy < 0 ? 0 : 2;
        }

        private void recompute() {
            for (int i = 0; i < 4; i++) {
                boolean want = false;
                for (int z : pointerZone.values()) if (z == i) want = true;
                if (want == pressed[i]) continue;
                pressed[i] = want;
                dispatch(want ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP, keys[i]);
            }
            invalidate();
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                case MotionEvent.ACTION_POINTER_DOWN: {
                    int idx = e.getActionIndex();
                    int zone = zoneAt(e.getX(idx), e.getY(idx));
                    if (zone >= 0) {
                        pointerZone.put(e.getPointerId(idx), zone);
                        recompute();
                        performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                    }
                    return true;
                }
                case MotionEvent.ACTION_MOVE: {
                    boolean changed = false;
                    for (int i = 0; i < e.getPointerCount(); i++) {
                        int id = e.getPointerId(i);
                        if (!pointerZone.containsKey(id)) continue;
                        int zone = zoneAt(e.getX(i), e.getY(i));
                        if (zone < 0) {
                            pointerZone.remove(id);
                            changed = true;
                        } else if (pointerZone.get(id) != zone) {
                            pointerZone.put(id, zone);
                            changed = true;
                        }
                    }
                    if (changed) recompute();
                    return true;
                }
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_POINTER_UP: {
                    int idx = e.getActionIndex();
                    pointerZone.remove(e.getPointerId(idx));
                    recompute();
                    return true;
                }
                case MotionEvent.ACTION_CANCEL: {
                    pointerZone.clear();
                    recompute();
                    return true;
                }
            }
            return super.onTouchEvent(e);
        }

        @Override
        protected void onDraw(Canvas c) {
            float cx = getWidth() / 2f;
            float cy = getHeight() / 2f;
            float r = Math.min(cx, cy) * 0.94f;
            c.drawCircle(cx, cy, r, bgPaint);
            float inset = r * 0.62f;
            bounds.set(cx - r + dp(3), cy - r + dp(3), cx + r - dp(3), cy + r - dp(3));
            c.drawCircle(cx, cy, r * 0.36f, pressed[0] || pressed[1] || pressed[2] || pressed[3] ? activePaint : bgPaint);

            float len = r * 0.32f;
            float off = r * 0.6f;
            for (int i = 0; i < 4; i++) {
                float x = cx;
                float y = cy;
                float ang;
                switch (i) {
                    case 0: y = cy - off; ang = -90; break;
                    case 1: x = cx + off; ang = 0; break;
                    case 2: y = cy + off; ang = 90; break;
                    default: x = cx - off; ang = 180; break;
                }
                arrowPaint.setColor(pressed[i] ? 0xFFFFFFFF : 0xF2FFFFFF);
                arrow.reset();
                double rad = Math.toRadians(ang);
                float tipX = x + (float) Math.cos(rad) * len * 0.6f;
                float tipY = y + (float) Math.sin(rad) * len * 0.6f;
                float baseX = x - (float) Math.cos(rad) * len * 0.4f;
                float baseY = y - (float) Math.sin(rad) * len * 0.4f;
                arrow.moveTo(baseX, baseY);
                arrow.lineTo(tipX, tipY);
                float px = -(tipY - baseY);
                float py = (tipX - baseX);
                float norm = (float) Math.hypot(px, py);
                px = px / norm * len * 0.42f;
                py = py / norm * len * 0.42f;
                arrow.moveTo(tipX - px - (tipX - baseX) * 0.12f, tipY - py - (tipY - baseY) * 0.12f);
                arrow.lineTo(tipX, tipY);
                arrow.lineTo(tipX + px - (tipX - baseX) * 0.12f, tipY + py - (tipY - baseY) * 0.12f);
                c.drawPath(arrow, arrowPaint);
            }
        }
    }

    /* ------------------------------------------------------- botão de ação */

    private class KeyButton extends View {
        private final String label;
        private final int code;
        private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
        private boolean down;

        KeyButton(Context c, String label, int code) {
            super(c);
            this.label = label;
            this.code = code;
            fill.setColor(0x8C202429);
            ring.setStyle(Paint.Style.STROKE);
            ring.setStrokeWidth(dp(1.6f));
            ring.setColor(0x59FFFFFF);
            text.setColor(Color.WHITE);
            text.setTextAlign(Paint.Align.CENTER);
            text.setTypeface(Typeface.DEFAULT_BOLD);
            setClickable(true);
        }

        private void set(boolean press) {
            if (down == press) return;
            down = press;
            dispatch(press ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP, code);
            if (press) performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            invalidate();
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    set(true);
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    set(false);
                    return true;
            }
            return true;
        }

        @Override
        protected void onDraw(Canvas c) {
            float cx = getWidth() / 2f;
            float cy = getHeight() / 2f;
            float r = Math.min(cx, cy) - dp(2);
            fill.setColor(down ? 0xCCD50000 : 0x8C202429);
            ring.setColor(down ? 0xFFFFFFFF : 0x59FFFFFF);
            c.drawCircle(cx, cy, r, fill);
            c.drawCircle(cx, cy, r, ring);
            text.setTextSize(r * 0.95f);
            text.setColor(down ? 0xFFFFFFFF : 0xF2FFFFFF);
            Paint.FontMetrics fm = text.getFontMetrics();
            float baseline = cy - (fm.ascent + fm.descent) / 2f;
            c.drawText(label, cx, baseline, text);
        }
    }
}
