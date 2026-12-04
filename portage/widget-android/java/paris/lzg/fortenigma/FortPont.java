package paris.lzg.fortenigma;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONObject;

/**
 * Fort Énigma — l'instantané de la partie, vu depuis le widget.
 *
 * Le widget est du code Java : il ne voit ni le jeu, qui tourne dans une
 * WebView, ni ses sauvegardes, qui vivent dans le localStorage de celle-ci.
 * Le module « fort-widget-pont » du jeu recopie donc un petit instantané
 * (clés, épreuves, contrat du Gardien, assiduité, passage d'effraction résolu
 * par le jeu) dans les SharedPreferences d'Android, via le greffon Preferences
 * de Capacitor. Cette classe le relit, et ne suppose jamais qu'il est là :
 * sans application lancée au moins une fois, tous les champs valent zéro et
 * {@link #present} est faux, auquel cas le widget retombe sur son propre
 * calendrier.
 */
public final class FortPont {

    /** Fichier de préférences du greffon Preferences de Capacitor (son groupe par défaut). */
    private static final String FICHIER = "CapacitorStorage";
    private static final String CLE = "fort-widget";
    private static final long JOUR_MS = 86400000L;

    /** Vrai si le jeu a déjà déposé un instantané lisible. */
    public final boolean present;
    /** Date de l'instantané, en millisecondes. */
    public final long maj;
    public final int cles, doublons, faites, total, serie;
    /** Intitulé du contrat du Gardien, ou null s'il n'y en a pas pour aujourd'hui. */
    public final String contrat;
    public final int contratProgres, contratBut;
    public final boolean contratFait;
    /** Passage d'effraction tel que le jeu l'a résolu (météo comprise), ou null. */
    public final String passage;
    /** Soir auquel ce passage appartient, au format aaaa-mm-jj, ou null. */
    public final String passageSoir;

    private FortPont(JSONObject o) {
        present = o != null;
        if (o == null) {
            maj = 0L;
            cles = doublons = faites = total = serie = 0;
            contrat = null; contratProgres = contratBut = 0; contratFait = false;
            passage = null; passageSoir = null;
            return;
        }
        maj = o.optLong("maj", 0L);
        cles = o.optInt("cles", 0);
        doublons = o.optInt("doublons", 0);
        faites = o.optInt("faites", 0);
        total = o.optInt("total", 0);
        serie = o.optInt("serie", 0);
        contrat = texte(o, "contrat");
        contratProgres = o.optInt("contratProgres", 0);
        contratBut = o.optInt("contratBut", 0);
        contratFait = o.optBoolean("contratFait", false);
        passage = texte(o, "passage");
        passageSoir = texte(o, "passageSoir");
    }

    private static String texte(JSONObject o, String nom) {
        String v = o.optString(nom, "");
        return v == null || v.length() == 0 || "null".equals(v) ? null : v;
    }

    public static FortPont lire(Context ctx) {
        try {
            SharedPreferences p = ctx.getSharedPreferences(FICHIER, Context.MODE_PRIVATE);
            String brut = p.getString(CLE, null);
            if (brut == null || brut.length() == 0) return new FortPont(null);
            return new FortPont(new JSONObject(brut));
        } catch (Exception e) {
            return new FortPont(null);
        }
    }

    /**
     * Nombre de jours écoulés depuis la dernière partie, mesuré maintenant et
     * non à l'écriture de l'instantané : c'est ce qui permet au Fort de
     * s'empoussiérer tout seul, même si le jeu n'est plus jamais lancé.
     */
    public int joursDAbsence(long maintenant) {
        if (!present || maj <= 0L) return 0;
        long d = maintenant - maj;
        return d <= 0L ? 0 : (int) (d / JOUR_MS);
    }

    /** Vrai s'il y a une partie entamée dont on peut parler. */
    public boolean partieEnCours() {
        return present && (cles > 0 || faites > 0);
    }

    /** Toutes les clés de la partie sont au trousseau. */
    public boolean trousseauComplet() {
        return present && total > 0 && cles >= total;
    }
}
