package paris.lzg.fortenigma;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.SystemClock;
import android.util.SizeF;
import android.view.View;
import java.util.Calendar;
import java.util.HashMap;
import java.util.Map;
import android.widget.RemoteViews;

/**
 * Fort Énigma — widget de l'écran d'accueil.
 *
 * Il tient trois formats : le sceau (1 x 1) qui ne montre que le trousseau, le
 * bandeau (2 x 1) qui ne montre que le décompte et le passage, et le panneau
 * complet où le Gardien parle. Tout est calculé sur le téléphone, sans réseau.
 *
 * Deux choix méritent un mot. Le décompte est un Chronometer en mode décompte :
 * il s'égrène dans le processus du lanceur, de sorte que l'heure reste vivante
 * sans qu'on réveille jamais l'application — c'est aussi pourquoi
 * updatePeriodMillis vaut zéro et qu'un seul réveil, à 6 h ou 18 h, suffit. Et
 * l'état du Fort vient de l'instantané que le jeu dépose ({@link FortPont}) :
 * sans lui le widget reste juste, mais muet sur la partie.
 */
public class FortWidget extends AppWidgetProvider {
    static final String MAJ = "paris.lzg.fortenigma.FORT_WIDGET_MAJ";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, vues(ctx));
        programmer(ctx);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        String a = intent.getAction();
        if (MAJ.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            onUpdate(ctx, mgr, mgr.getAppWidgetIds(new ComponentName(ctx, FortWidget.class)));
        }
    }

    @Override
    public void onDisabled(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(alarme(ctx));
    }

    /** Une mise en page par taille sur Android 12 et au-delà, le panneau complet avant. */
    static RemoteViews vues(Context ctx) {
        Calendar now = Calendar.getInstance();
        FortPont pont = FortPont.lire(ctx);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> tailles = new HashMap<>();
            tailles.put(new SizeF(100f, 100f), sceau(ctx, pont, now));
            tailles.put(new SizeF(180f, 60f), bandeau(ctx, pont, now));
            tailles.put(new SizeF(250f, 100f), panneau(ctx, pont, now, false));
            tailles.put(new SizeF(250f, 180f), panneau(ctx, pont, now, true));
            return new RemoteViews(tailles);
        }
        return panneau(ctx, pont, now, false);
    }

    /* ------------------------------------------------------------------ */
    /* les trois formats                                                   */
    /* ------------------------------------------------------------------ */

    /** Panneau complet : le Gardien parle, le décompte court, le passage s'annonce. */
    static RemoteViews panneau(Context ctx, FortPont pont, Calendar now, boolean haut) {
        boolean nuit = FortSoir.ferme(now);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.fort_widget);
        habiller(v, pont, nuit, now);
        decompte(ctx, v, nuit, now);
        String passage = passage(ctx, pont, nuit, now);
        v.setTextViewText(R.id.fw_passage, passage);

        String voix = FortVoix.ligne(ctx, pont, nuit, now.getTimeInMillis());
        v.setTextViewText(R.id.fw_voix, voix);

        String progres = haut ? FortVoix.progres(ctx, pont) : null;
        v.setViewVisibility(R.id.fw_progres, progres == null ? View.GONE : View.VISIBLE);
        if (progres != null) v.setTextViewText(R.id.fw_progres, progres);

        v.setTextViewText(R.id.fw_jouer, ctx.getString(bouton(pont, nuit, now)));
        v.setContentDescription(R.id.fw_racine, ctx.getString(R.string.fort_widget_lecture, voix, passage));
        ouvrir(ctx, v, R.id.fw_jouer);
        return v;
    }

    /** Bandeau : le décompte et le passage, rien de plus. */
    static RemoteViews bandeau(Context ctx, FortPont pont, Calendar now) {
        boolean nuit = FortSoir.ferme(now);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.fort_widget_compact);
        habiller(v, pont, nuit, now);
        decompte(ctx, v, nuit, now);
        String passage = passage(ctx, pont, nuit, now);
        v.setTextViewText(R.id.fw_passage, passage);
        v.setContentDescription(R.id.fw_racine, ctx.getString(R.string.fort_widget_lecture, "", passage));
        ouvrir(ctx, v, 0);
        return v;
    }

    /** Sceau : le trousseau de la partie en cours. */
    static RemoteViews sceau(Context ctx, FortPont pont, Calendar now) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.fort_widget_cle);
        habiller(v, pont, FortSoir.ferme(now), now);
        v.setTextViewText(R.id.fw_sceau_compte, ctx.getString(R.string.fort_widget_cles_compte, pont.cles));
        v.setContentDescription(R.id.fw_racine, ctx.getString(R.string.fort_widget_lecture_cle, pont.cles));
        ouvrir(ctx, v, 0);
        return v;
    }

    /* ------------------------------------------------------------------ */
    /* morceaux communs                                                    */
    /* ------------------------------------------------------------------ */

    /** Le fond, selon l'heure et selon l'assiduité : vif, de nuit, de jour, ou assoupi. */
    static void habiller(RemoteViews v, FortPont pont, boolean nuit, Calendar now) {
        int humeur = FortVoix.humeur(pont, now.getTimeInMillis());
        int fond = humeur == FortVoix.ENDORMI
            ? R.drawable.fort_widget_fond_endormi
            : (nuit ? R.drawable.fort_widget_fond_nuit : R.drawable.fort_widget_fond_jour);
        v.setInt(R.id.fw_racine, "setBackgroundResource", fond);
    }

    /**
     * Le décompte jusqu'au prochain basculement. On donne au Chronometer une
     * base sur l'horloge de fonctionnement, seule référence qu'il connaisse.
     */
    static void decompte(Context ctx, RemoteViews v, boolean nuit, Calendar now) {
        long restant = FortSoir.prochainChangement(now) - System.currentTimeMillis();
        if (restant < 0L) restant = 0L;
        v.setTextViewText(R.id.fw_minuteur_titre,
            ctx.getString(nuit ? R.string.fort_widget_avant_le_jour : R.string.fort_widget_avant_la_nuit));
        v.setChronometer(R.id.fw_compte, SystemClock.elapsedRealtime() + restant, null, true);
        v.setChronometerCountDown(R.id.fw_compte, true);
    }

    static String passage(Context ctx, FortPont pont, boolean nuit, Calendar now) {
        int p = FortSoir.passageSelonLeJeu(pont, now);
        return ctx.getString(nuit ? R.string.fort_widget_passage_nuit : R.string.fort_widget_passage_soir,
            FortSoir.COURT[p], FortSoir.ICONE[p]);
    }

    static int bouton(FortPont pont, boolean nuit, Calendar now) {
        if (FortVoix.humeur(pont, now.getTimeInMillis()) == FortVoix.ENDORMI) return R.string.fort_widget_revenir;
        return nuit ? R.string.fort_widget_effraction : R.string.fort_widget_jouer;
    }

    /** Un appui ouvre le jeu, sur la racine et sur le bouton s'il y en a un. */
    static void ouvrir(Context ctx, RemoteViews v, int bouton) {
        Intent lancer = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (lancer == null) return;
        lancer.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, lancer,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.fw_racine, pi);
        if (bouton != 0) v.setOnClickPendingIntent(bouton, pi);
    }

    static PendingIntent alarme(Context ctx) {
        Intent i = new Intent(ctx, FortWidget.class).setAction(MAJ);
        return PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Réveil (inexact, sans permission particulière) à 6 h ou 18 h pour basculer jour / nuit. */
    static void programmer(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.setAndAllowWhileIdle(AlarmManager.RTC, FortSoir.prochainChangement(Calendar.getInstance()), alarme(ctx));
    }
}
