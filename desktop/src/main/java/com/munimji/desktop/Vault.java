package com.munimji.desktop;

import com.munimji.database.ShopCounter;
import io.github.pasichdev.sealite.SealiteDriver;
import io.github.pasichdev.sealite.SealiteKey;
import org.json.JSONObject;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.HashMap;

final class Vault implements AutoCloseable {
    private final SealiteDriver driver;
    private final ShopCounter counter;

    Vault(Path file, char[] password) {
        try (var key = SealiteKey.Companion.passphrase(password)) {
            driver = new SealiteDriver(key);
        } finally {
            Arrays.fill(password, '\0');
        }
        counter = new ShopCounter(file.toString(), driver);
        try {
            call("state", new JSONObject());
        } catch (Throwable failure) {
            close();
            throw failure;
        }
    }

    JSONObject call(String action, JSONObject payload) {
        var fields = new HashMap<String,String>();
        for (var k: payload.keySet()) if (payload.get(k) instanceof String v) fields.put(k,v);
        return new JSONObject(counter.call(action,fields));
    }

    public void close() {
        try { counter.close(); } finally { driver.close(); }
    }
}
