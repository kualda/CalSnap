package app.calsnap.auth;

import android.content.Context;
import android.security.keystore.*;
import android.util.AtomicFile;
import java.io.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class Vault {
    private static final String ALIAS = "calsnap.openai.v1";
    private final AtomicFile file;
    private final File installation;

    Vault(Context context) {
        File root = context.getNoBackupFilesDir();
        file = new AtomicFile(new File(root,"session.enc"));
        installation = new File(root,"host.id");
    }

    UUID host() throws Exception {
        AtomicFile id = new AtomicFile(installation);
        if (!installation.exists()) {
            UUID uuid = UUID.randomUUID();
            write(id,uuid.toString().getBytes(StandardCharsets.US_ASCII));
        }
        return UUID.fromString(new String(id.readFully(),StandardCharsets.US_ASCII));
    }

    private static void write(AtomicFile target, byte[] bytes) throws IOException {
        FileOutputStream out = target.startWrite();
        try {
            out.write(bytes);
            target.finishWrite(out);
        } catch (IOException e) {
            target.failWrite(out);
            throw e;
        }
    }

    private KeyStore store() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        return ks;
    }

    private Key key(boolean create) throws Exception {
        Key k = store().getKey(ALIAS,null);
        if (k != null) return k;
        if (!create) throw new KeyStoreException();
        KeyGenerator g = KeyGenerator.getInstance("AES","AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }

    JSONObject read() throws Exception {
        byte[] raw;
        try { raw = file.readFully(); } catch (FileNotFoundException missing) { return null; }
        if (raw.length < 28) throw new IOException();
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,raw,0,12));
        byte[] data = c.doFinal(raw,12,raw.length-12);
        try { return new JSONObject(new String(data,StandardCharsets.UTF_8)); }
        finally { Arrays.fill(data,(byte)0); }
    }

    void save(JSONObject record) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE,key(true));
        byte[] iv = c.getIV();
        if (iv.length != 12) throw new GeneralSecurityException();
        byte[] plain = record.toString().getBytes(StandardCharsets.UTF_8);
        try {
            byte[] encrypted = c.doFinal(plain);
            byte[] raw = Arrays.copyOf(iv,iv.length+encrypted.length);
            System.arraycopy(encrypted,0,raw,iv.length,encrypted.length);
            write(file,raw);
        } finally { Arrays.fill(plain,(byte)0); }
    }

    void clear() throws Exception {
        file.delete();
        store().deleteEntry(ALIAS);
    }
}
