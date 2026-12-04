package paris.lzg.fortenigma;

import android.content.Context;
import java.util.Calendar;

/**
 * Fort Énigma — la voix du Gardien sur l'écran d'accueil.
 *
 * Le widget ne dit pas un état, il dit une phrase. Celle-ci est choisie selon
 * ce que le jeu a déposé de la partie (absence, clés au trousseau, contrat du
 * jour, assiduité) puis, à l'intérieur de ce registre, selon le jour : elle
 * tient la journée entière, et change le lendemain.
 */
public final class FortVoix {
    private FortVoix() {}

    /** État visuel du Fort, qui suit l'assiduité du joueur. */
    public static final int VIF = 0, CALME = 1, ENDORMI = 2;

    /**
     * Le Fort s'assoupit au bout de trois jours sans visite ; il rougeoie au
     * contraire après trois soirs de suite. Entre les deux, il veille.
     */
    public static int humeur(FortPont pont, long maintenant) {
        if (!pont.present) return CALME;
        if (pont.joursDAbsence(maintenant) >= 3) return ENDORMI;
        if (pont.serie >= 3) return VIF;
        return CALME;
    }

    /**
     * La phrase du Gardien. Jamais vide : sans instantané du jeu, elle parle
     * du Fort plutôt que du joueur.
     */
    public static String ligne(Context ctx, FortPont pont, boolean nuit, long maintenant) {
        int jours = pont.joursDAbsence(maintenant);

        if (pont.present && jours >= 6) return choisir(ctx, R.array.fort_voix_oubli, maintenant);
        if (pont.present && jours >= 2) return choisir(ctx, R.array.fort_voix_absence, maintenant);
        if (pont.contratFait) return choisir(ctx, R.array.fort_voix_contrat_fait, maintenant);
        if (pont.trousseauComplet()) return choisir(ctx, R.array.fort_voix_trousseau, maintenant);
        if (pont.cles > 0) {
            String m = choisir(ctx, R.array.fort_voix_cles, maintenant);
            return String.format(m, pont.cles);
        }
        if (pont.serie >= 3) {
            String m = choisir(ctx, R.array.fort_voix_serie, maintenant);
            return String.format(m, pont.serie);
        }
        return choisir(ctx, nuit ? R.array.fort_voix_nuit : R.array.fort_voix_jour, maintenant);
    }

    /** Une ligne du registre, stable sur la journée. */
    private static String choisir(Context ctx, int tableau, long maintenant) {
        String[] lignes = ctx.getResources().getStringArray(tableau);
        if (lignes.length == 0) return "";
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(maintenant);
        int i = (int) (FortSoir.hache(FortSoir.cle(c) + tableau) % lignes.length);
        return lignes[i];
    }

    /** Ce que le widget affiche de la partie, en une ligne, ou null s'il n'y a rien à en dire. */
    public static String progres(Context ctx, FortPont pont) {
        if (!pont.present) return null;
        if (pont.contrat != null && !pont.contratFait && pont.contratBut > 0) {
            return ctx.getString(R.string.fort_widget_contrat,
                pont.contrat, pont.contratProgres, pont.contratBut);
        }
        if (pont.contratFait) return ctx.getString(R.string.fort_widget_contrat_fait);
        if (pont.partieEnCours() && pont.total > 0) {
            return ctx.getString(R.string.fort_widget_partie, pont.cles, pont.faites, pont.total);
        }
        if (pont.serie > 1) return ctx.getString(R.string.fort_widget_serie, pont.serie);
        return null;
    }
}
