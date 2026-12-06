package app.virgins.preview

import android.app.Activity
import android.os.Bundle
import android.graphics.Color
import android.graphics.Typeface
import android.view.WindowManager
import android.view.View
import android.widget.*
import android.text.InputType
import org.json.JSONObject
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private var token: String? = null
    private var generation = 0
    private var busy = false
    private var paused = false
    private lateinit var root: LinearLayout
    private val plum = Color.rgb(57,33,76)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        home()
    }
    private fun layout(title: String) {
        val scroll = ScrollView(this)
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(32, 72, 32, 48)
            setBackgroundColor(Color.rgb(250,247,242))
        }
        scroll.addView(root); setContentView(scroll)
        text("VIRGINS.  /  SYNTHETIC ONLY", 14)
        text(title, 28)
    }
    private fun text(value: String, size: Int = 16) {
        root.addView(TextView(this).apply {
            text = value; textSize = size.toFloat(); setTextColor(plum); setPadding(0,8,0,12)
            if(size > 20) setTypeface(null, Typeface.BOLD)
        })
    }
    private fun action(label: String, f: () -> Unit) {
        root.addView(Button(this).apply { text = label; isAllCaps = false; setOnClickListener { if (!busy) f() } })
    }
    private fun field(hintText: String, password: Boolean = false): EditText {
        return EditText(this).apply {
            hint = hintText; setSingleLine(true)
            inputType = if(password) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_CLASS_TEXT
            root.addView(this)
        }
    }
    private fun json(vararg pairs: Pair<String, Any>) = JSONObject().apply { pairs.forEach { put(it.first,it.second) } }
    private fun call(path: String, body: JSONObject? = null, authenticated: Boolean = true, done: (JSONObject) -> Unit) {
        if (!BuildConfig.DEBUG || busy || paused) return
        busy = true
        val stamp = generation
        val auth = if (authenticated) token else null
        worker.execute {
            var conn: HttpURLConnection? = null
            try {
                val request = (URL("http://127.0.0.1:3000/api/v1/" + path).openConnection() as HttpURLConnection)
                conn = request
                request.instanceFollowRedirects = false
                request.connectTimeout = 5000; request.readTimeout = 8000
                request.requestMethod = if (body == null) "GET" else "POST"
                request.setRequestProperty("Accept","application/json")
                auth?.let { request.setRequestProperty("Authorization","Bearer " + it) }
                if (body != null) {
                    request.doOutput = true
                    request.setRequestProperty("Content-Type","application/json")
                    request.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                }
                val status = request.responseCode
                val stream = if(status in 200..299) request.inputStream else request.errorStream
                val bytes = stream?.use { input ->
                    val output = java.io.ByteArrayOutputStream()
                    val buffer = ByteArray(4096)
                    while (true) {
                        val count = input.read(buffer)
                        if (count < 0) break
                        if (output.size() + count > 262144) throw IllegalStateException("Response too large")
                        output.write(buffer, 0, count)
                    }
                    output.toByteArray()
                } ?: byteArrayOf()
                if(bytes.size>262144) throw IllegalStateException("Response too large")
                val data = JSONObject(String(bytes, Charsets.UTF_8))
                runOnUiThread {
                    busy = false
                    if(stamp != generation || paused || isFinishing) return@runOnUiThread
                    if(status in 200..299) done(data) else {
                        if(status == 401 && authenticated) { token = null; home() }
                        text("Request failed (" + status + ").")
                    }
                }
            } catch(e: Exception) {
                runOnUiThread { busy = false; if(stamp == generation && !paused && !isFinishing) text("Cannot reach local preview. Check adb reverse and backend.") }
            } finally { conn?.disconnect() }
        }
    }
    private fun home() {
        layout("Love worth waiting for.")
        text("Use fictional data only. Create and activate test accounts using the web preview.")
        if(!BuildConfig.DEBUG) { text("Network disabled in release builds."); return }
        val email = field("Synthetic email")
        val pass = field("Password",true)
        action("Sign in") {
            val p = pass.text.toString(); pass.text.clear()
            call("id/login",json("email" to email.text.toString(),"password" to p),false) {
                token = it.optString("token").takeIf { s -> s.matches(Regex("[A-Za-z0-9_-]{43}")) }
                if(token != null) dashboard() else text("Invalid response.")
            }
        }
    }
    private fun dashboard() {
        layout("Your space")
        text("Private content • Respect member privacy.")
        action("Account status") { call("id/me") { data -> layout("Account"); text("State: "+data.optString("state")); text("Adult assurance: "+data.optBoolean("ageAssured")); back() } }
        action("Discover") { members("match/discover","profiles","Discover") }
        action("Matches") { members("match/matches","matches","Matches") }
        action("Messages") { members("connect/inbox","conversations","Messages") }
        action("Billing status") { call("plus/status") { data -> layout("VIRGINS PLUS"); text("Plan: "+data.optString("plan")); text("Synthetic only. No automatic renewal."); back() } }
        action("Privacy shield") { conceal() }
        action("Sign out") { call("id/logout",JSONObject()) { token=null; home() } }
        action("Forget local session") { token=null; generation++; home() }
    }
    private fun back() { action("Back to dashboard") { dashboard() } }
    private fun members(path: String, key: String, title: String) {
        call(path) { data ->
            layout(title)
            val rows = data.optJSONArray(key) ?: JSONArray()
            if(rows.length()==0) text("Nothing to show.")
            for(i in 0 until rows.length()) {
                val item = rows.optJSONObject(i) ?: continue
                val id = item.optString("id")
                text(item.optString("displayName"),20)
                if(title=="Discover") {
                    text(item.optString("bio"))
                    text("Compatibility: "+item.optInt("score")+"/100 (heuristic)")
                    action("Like") { call("match/like",json("targetId" to id)) { text(if(it.optBoolean("matched")) "Mutual match created." else "Like saved.") } }
                } else if(title=="Messages") action("Open conversation") { conversation(id,item.optString("displayName")) }
                action("Block") { android.app.AlertDialog.Builder(this).setMessage("Block this account?").setNegativeButton("Cancel",null).setPositiveButton("Block") { _,_ -> call("match/block",json("targetId" to id)) { dashboard() } }.show().also { it.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE) } }
                action("Report scam") { android.app.AlertDialog.Builder(this).setMessage("Submit a scam report?").setNegativeButton("Cancel",null).setPositiveButton("Report") { _,_ -> call("secure/report",json("targetId" to id,"category" to "scam")) { text("Report submitted.") } }.show().also { it.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE) } }
            }
            back()
        }
    }
    private fun conversation(id: String,name: String) {
        call("connect/history",json("targetId" to id)) { data ->
            layout(name)
            val rows = data.optJSONArray("messages") ?: JSONArray()
            for(i in rows.length()-1 downTo 0) { val m = rows.optJSONObject(i) ?: continue; text((if(m.optBoolean("isMine")) "You: " else "Match: ")+m.optString("body")) }
            val input = field("Message")
            action("Send") { val value=input.text.toString(); call("connect/send",json("targetId" to id,"clientId" to UUID.randomUUID().toString(),"body" to value)) { conversation(id,name) } }
            action("Refresh") { conversation(id,name) }; back()
        }
    }
    private fun conceal() {
        generation++
        layout("Private content hidden")
        if(token!=null) action("Resume") { dashboard() } else action("Sign in") { home() }
    }
    override fun onPause() { paused=true; conceal(); super.onPause() }
    override fun onResume() { super.onResume(); paused=false }
    override fun onDestroy() { generation++; token=null; worker.shutdownNow(); super.onDestroy() }
}
