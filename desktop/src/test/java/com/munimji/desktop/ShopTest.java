package com.munimji.desktop;

import org.json.JSONObject;
import org.junit.Test;
import java.nio.file.*;
import java.util.*;
import static org.junit.Assert.*;

public class ShopTest {
    @Test public void encryptedRestartAndConfirmations() throws Exception {
        Path db = Files.createTempDirectory("shop-test").resolve("shop.db");
        String password = UUID.randomUUID().toString();
        try (var shop = new Vault(db, password.toCharArray())) {
            for (String line : Files.readAllLines(Path.of("../evals/edge_cases.jsonl"))) {
                var row = new JSONObject(line);
                if (!"desktop".equals(row.optString("suite"))) continue;
                var input = row.getJSONObject("input");
                String before = shop.call("state", new JSONObject()).toString();
                var preview = shop.call("preview", input);
                assertEquals(before, shop.call("state", new JSONObject()).toString());
                if (row.has("error")) {
                    assertEquals(row.getString("error"), preview.getString("error"));
                    continue;
                }
                if (row.has("due")) assertEquals(row.getString("due"), preview.getString("due"));
                shop.call("cancel",new JSONObject());
                assertFalse(shop.call("confirm",preview).optBoolean("saved"));
                assertEquals(before, shop.call("state",new JSONObject()).toString());
                var draft=shop.call("preview",input);
                assertTrue(shop.call("confirm",draft).getBoolean("saved"));
                String after=shop.call("state",new JSONObject()).toString();
                shop.call("confirm",draft);
                assertEquals(after,shop.call("state",new JSONObject()).toString());
            }
        }
        assertFalse(new String(Files.readAllBytes(db),java.nio.charset.StandardCharsets.ISO_8859_1).contains("Ramesh"));
        assertThrows(Exception.class, () -> {try(var wrong = new Vault(db,UUID.randomUUID().toString().toCharArray())) {
            wrong.call("state",new JSONObject());
        }});
        try (var shop = new Vault(db,password.toCharArray())) {
            var s=shop.call("state",new JSONObject());
            assertEquals("20.00",s.getJSONArray("customers").getJSONObject(0).getString("pending"));
            assertEquals("100.50",s.getJSONArray("suppliers").getJSONObject(0).getString("due"));
            assertEquals("4.5 kg",s.getJSONArray("items").getJSONObject(0).getString("remaining"));
            assertTrue(s.getJSONArray("items").getJSONObject(0).getBoolean("low"));
            assertEquals(5,s.getJSONArray("history").length());
        }
    }
}
