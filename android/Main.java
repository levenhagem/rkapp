package io.github.levenhagem.rkapp;
import android.app.*;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public class Main extends Activity {
    static final String HOME="https://rk.invalid/index.html";
    static final String PAGES="https://levenhagem.github.io/rkapp/";
    WebView web;
    ValueCallback<Uri[]> chooser;
    volatile byte[] html;
    boolean started;
    OutputStream output;

    static byte[] read(InputStream source) throws IOException {
        try(InputStream in=source){
            ByteArrayOutputStream buf=new ByteArrayOutputStream();
            byte[] block=new byte[8192];
            int n;
            while((n=in.read(block))!=-1){
                if(buf.size()+n>4194304) throw new IOException();
                buf.write(block,0,n);
            }
            return buf.toByteArray();
        }
    }
    void update(){
        try {
            HttpURLConnection c=(HttpURLConnection)new URL(PAGES+"?v="+System.currentTimeMillis()).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(5000);
            c.setReadTimeout(7000);
            c.setUseCaches(false);
            try{
                if(c.getResponseCode()!=200)return;
                byte[] bytes=read(c.getInputStream());
                String content=new String(bytes,StandardCharsets.UTF_8);
                if(!content.contains("indexedDB.open('RK'")||!content.contains("</html>"))return;
                try(FileOutputStream out=openFileOutput("next",MODE_PRIVATE)){out.write(bytes);}
                if(getFileStreamPath("next").renameTo(getFileStreamPath("current")))
                    runOnUiThread(()->{if(!started){html=bytes;launch();}});
            }finally{c.disconnect();}
        }catch(IOException ignored){}
    }
    NotificationManager notifications;
    void enableAlerts(){
        getSharedPreferences("rk",0).edit().putBoolean("alerts",true).apply();
        if(android.os.Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},25);
            return;
        }
        notice(notifications.areNotificationsEnabled()?"Avisos do mural ativados":"Permita notificações nas configurações do RK");
    }
    static synchronized void notifyNote(android.content.Context c,String id,boolean reply,String text){
        if(!id.matches("[a-f0-9-]{36}"))return;
        String key="note:"+id+":"+reply;
        android.content.SharedPreferences prefs=c.getSharedPreferences("rk",0);
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(prefs.getBoolean(key,false)||!nm.areNotificationsEnabled())return;
        Intent intent=new Intent(c,Main.class).setAction(key).putExtra("note",id).putExtra("reply",reply)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap=PendingIntent.getActivity(c,29,intent,PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b=new Notification.Builder(c);
        if(android.os.Build.VERSION.SDK_INT>=26){
            nm.createNotificationChannel(new NotificationChannel("mural","Mural",NotificationManager.IMPORTANCE_DEFAULT));
            b.setChannelId("mural");
        }
        nm.notify(key,29,b.setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle("Mural")
            .setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(tap)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).build());
        prefs.edit().putBoolean(key,true).apply();
    }
    String consumeNote(){
        Intent i=getIntent();
        String id=i.getStringExtra("note");
        if(id==null||!id.matches("[a-f0-9-]{36}"))return "";
        i.removeExtra("note");
        return id+(i.getBooleanExtra("reply",false)?":reply":"");
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);setIntent(intent);
        if(HOME.equals(web.getUrl()))web.evaluateJavascript("window.checkLetterTap?.()",null);
    }
    void registerInbox(String secret){
        android.app.job.JobScheduler scheduler=getSystemService(android.app.job.JobScheduler.class);
        android.content.SharedPreferences prefs=getSharedPreferences("rk",0);
        if(!secret.matches("[a-f0-9]{64}")){
            scheduler.cancel(29);prefs.edit().remove("inbox").remove("cursor").apply();notifications.cancelAll();return;
        }
        if(secret.equals(prefs.getString("inbox",""))&&scheduler.getPendingJob(29)!=null)return;
        prefs.edit().putString("inbox",secret).putLong("cursor",0).apply();
        scheduler.schedule(new android.app.job.JobInfo.Builder(29,new android.content.ComponentName(this,Inbox.class))
            .setRequiredNetworkType(android.app.job.JobInfo.NETWORK_TYPE_ANY).setPeriodic(900000L).setPersisted(true).build());
    }
    public static class Inbox extends android.app.job.JobService {
        volatile Thread running;
        public boolean onStartJob(android.app.job.JobParameters params){
            running=new Thread(()->{
                android.content.SharedPreferences prefs=getSharedPreferences("rk",0);
                String secret=prefs.getString("inbox","");
                try{
                    if(secret.isEmpty()||!getSystemService(NotificationManager.class).areNotificationsEnabled())return;
                    HttpURLConnection conn=(HttpURLConnection)new URL("https://rmwbyxyydrdnclwtxupw.supabase.co/rest/v1/rpc/rk_mural_pending").openConnection();
                    conn.setInstanceFollowRedirects(false);conn.setDoOutput(true);conn.setConnectTimeout(10000);conn.setReadTimeout(10000);
                    conn.setRequestProperty("apikey","sb_publishable_XdISawIPy0Ur1tJdhHLVQg_Xyv_D4oH");
                    conn.setRequestProperty("Content-Type","application/json");
                    try(OutputStream out=conn.getOutputStream()){
                        out.write(new JSONObject().put("secret",secret).put("cursor_id",prefs.getLong("cursor",0)).toString().getBytes(StandardCharsets.UTF_8));
                    }
                    JSONArray result;
                    try{result=new JSONArray(new String(read(conn.getInputStream()),StandardCharsets.UTF_8));}
                    finally{conn.disconnect();}
                    for(int k=0;k<result.length();k++){
                        if(running!=Thread.currentThread()||!secret.equals(prefs.getString("inbox","")))return;
                        JSONObject item=result.getJSONObject(k);
                        boolean reply=item.getBoolean("reply");
                        String name=item.getString("name");
                        String[] templates={name+" escreveu um recadinho no mural! 💙","Chegou uma cartinha de "+name+" para você! 💌",name+" deixou um pouquinho de amor no mural. 💙","Tem uma surpresa de "+name+" esperando por você! 💙","Seu amor deixou uma mensagem especial! 💌"};
                        notifyNote(this,item.getString("note"),reply,reply?name+" respondeu ao seu recadinho! 💙":templates[(int)(Math.random()*templates.length)]);
                        prefs.edit().putLong("cursor",item.getLong("seq")).apply();
                    }
                }catch(Exception ignored){}finally{if(running==Thread.currentThread())jobFinished(params,false);}
            });
            running.start();return true;
        }
        public boolean onStopJob(android.app.job.JobParameters params){running=null;return true;}
    }
    static class Mondays {
        static final java.util.TimeZone ZONE=java.util.TimeZone.getTimeZone("America/Sao_Paulo");
        static java.util.Calendar date(int year,int month,int day){
            java.util.Calendar c=java.util.Calendar.getInstance(ZONE);
            c.clear();c.set(year,month-1,day,9,0,0);
            return c;
        }
        static long next(long now){
            java.util.Calendar c=date(2026,12,28);
            while(c.getTimeInMillis()<=now)c.add(java.util.Calendar.DATE,7);
            return c.getTimeInMillis();
        }
        static int number(long now,boolean authorized){
            java.util.Calendar c=date(2026,12,21);
            if(now<c.getTimeInMillis())return 0;
            int n=50;
            while(true){
                c.add(java.util.Calendar.DATE,1);
                if(now<c.getTimeInMillis()-9*3600000L)return n==50&&!authorized?0:n;
                c.add(java.util.Calendar.DATE,6);
                if(now<c.getTimeInMillis())return 0;
                n++;
            }
        }
    }
    public static class Weekly extends android.content.BroadcastReceiver {
        static boolean exact(AlarmManager a){
            return android.os.Build.VERSION.SDK_INT<31||a.canScheduleExactAlarms();
        }
        @Override public void onReceive(android.content.Context c,Intent intent){
            schedule(c,false);
        }
        static synchronized void schedule(android.content.Context c,boolean authorized){
            android.content.SharedPreferences prefs=c.getSharedPreferences("rk",0);
            AlarmManager alarms=c.getSystemService(AlarmManager.class);
            PendingIntent alarm=PendingIntent.getBroadcast(c,28,new Intent(c,Weekly.class),PendingIntent.FLAG_IMMUTABLE);
            if(!prefs.getBoolean("weekly",false)){alarms.cancel(alarm);return;}
            long now=System.currentTimeMillis(),next=Mondays.next(now);
            try{
                if(exact(alarms))alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,alarm);
                else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,alarm);
            }catch(SecurityException denied){alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,alarm);}
            int n=Mondays.number(now,authorized);
            NotificationManager manager=c.getSystemService(NotificationManager.class);
            if(n<=prefs.getInt("lastMonday",0)||!manager.areNotificationsEnabled())return;
            if(android.os.Build.VERSION.SDK_INT>=26){
                manager.createNotificationChannel(new NotificationChannel("mondays","Nossas segundas",NotificationManager.IMPORTANCE_DEFAULT));
                if(manager.getNotificationChannel("mondays").getImportance()==NotificationManager.IMPORTANCE_NONE)return;
            }
            String text="Hoje é a nossa "+n+"ª segunda-feira juntinhos!";
            Notification.Builder b=new Notification.Builder(c);
            if(android.os.Build.VERSION.SDK_INT>=26)b.setChannelId("mondays");
            PendingIntent tap=PendingIntent.getActivity(c,28,new Intent(c,Main.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE);
            manager.notify(28,b.setContentTitle("Nossas segundas 💙").setContentText(text)
                .setSmallIcon(android.R.drawable.ic_dialog_info).setAutoCancel(true).setContentIntent(tap)
                .setStyle(new Notification.BigTextStyle().bigText(text)).setVisibility(Notification.VISIBILITY_PRIVATE).build());
            prefs.edit().putInt("lastMonday",n).apply();
        }
    }
    String weekly(String command){
        if("settings".equals(command)){
            if(android.os.Build.VERSION.SDK_INT>=31)try{
                startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));
            }catch(Exception e){notice("Confira Alarmes e lembretes nas configurações do RK.");}
        }else{
            boolean enabled=!"off".equals(command);
            getSharedPreferences("rk",0).edit().putBoolean("weekly",enabled).putBoolean("todayAuthorized","today".equals(command)).apply();
            Weekly.schedule(this,"today".equals(command));
            if(!enabled)notifications.cancel(28);
        }
        return Weekly.exact(getSystemService(AlarmManager.class))?"exact":"approx";
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==25)Weekly.schedule(this,getSharedPreferences("rk",0).getBoolean("todayAuthorized",false));
    }
    void launch(){
        if(started||isDestroyed())return;
        started=true;
        web.loadUrl(HOME);
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        notifications=getSystemService(NotificationManager.class);
        getWindow().setStatusBarColor(0xff4169e1);
        web=new WebView(this);
        setContentView(web);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString()+" RKAlerts/1 RKWeekly/1 RKInbox/1");
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
                String u=req.getUrl().toString();
                if(HOME.equals(u))return new WebResourceResponse("text/html","UTF-8",new ByteArrayInputStream(html));
                if(u.equals("https://rk.invalid/Urbanist.ttf")){
                    try{return new WebResourceResponse("font/ttf",null,getAssets().open("Urbanist.ttf"));}catch(IOException ignored){}
                }
                return null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){
                if(!req.isForMainFrame())return false;
                Uri u=req.getUrl();
                if(HOME.equals(u.toString()))return false;
                if("https".equals(u.getScheme())&&req.hasGesture()){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){notice("Não foi possível abrir o link.");}
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onJsPrompt(WebView view,String url,String msg,String value,JsPromptResult result){
                if(!HOME.equals(url)||!HOME.equals(view.getUrl()))return false;
                if("rk-weekly".equals(msg)){result.confirm(weekly(value));return true;}
                if("rk-enable".equals(msg))enableAlerts();
                else if("rk-inbox".equals(msg))registerInbox(value);
                else if("rk-tap".equals(msg)){result.confirm(consumeNote());return true;}
                else if("rk-note".equals(msg)){
                    try{
                        JSONObject n=new JSONObject(value);
                        notifyNote(Main.this,n.getString("id"),n.getBoolean("reply"),n.getString("text"));
                    }catch(JSONException ignored){}
                }
                else return false;
                result.confirm("");
                return true;
            }
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=cb;
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                boolean multi=params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE;
                pick.setType(multi?"image/*":java.util.Arrays.asList(params.getAcceptTypes()).contains("audio/*")?"audio/*":"*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multi);
                try{startActivityForResult(pick,1);}catch(Exception e){chooser=null;cb.onReceiveValue(null);}
                return true;
            }
        });
        web.setDownloadListener((url,agent,content,type,len)->{
            if(!url.startsWith("blob:https://rk.invalid/")||output!=null)return;
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"RK-"+System.currentTimeMillis()+".json"),2);
        });
        try{html=read(openFileInput("current"));}
        catch(IOException e){
            try{html=read(getAssets().open("index.html"));}catch(IOException ex){finish();return;}
        }
        web.postDelayed(this::launch,1200);
        new Thread(this::update).start();
    }
    void notice(String message){Toast.makeText(this,message,Toast.LENGTH_LONG).show();}
    void exportChunk(int offset){
        web.evaluateJavascript("(window.rkCopy||'').slice("+offset+","+(offset+65536)+")",value->{
            try{
                String chunk=new JSONArray("["+value+"]").getString(0);
                if(chunk.isEmpty()){
                    if(offset==0)throw new IOException();
                    output.close();output=null;
                    web.evaluateJavascript("delete window.rkCopy",null);
                    notice("Cópia salva.");
                }else{
                    output.write(android.util.Base64.decode(chunk,0));
                    exportChunk(offset+chunk.length());
                }
            }catch(Exception e){closeOutput();notice("Falha ao salvar cópia.");}
        });
    }
    void closeOutput(){
        if(output!=null)try{output.close();}catch(IOException ignored){}
        output=null;
    }
    @Override protected void onActivityResult(int code,int result,Intent intent){
        super.onActivityResult(code,result,intent);
        if(code==1&&chooser!=null){
            Uri[] selected=null;
            if(result==RESULT_OK&&intent!=null){
                if(intent.getClipData()!=null){
                    selected=new Uri[intent.getClipData().getItemCount()];
                    for(int j=0;j<selected.length;j++)selected[j]=intent.getClipData().getItemAt(j).getUri();
                }else if(intent.getData()!=null)selected=new Uri[]{intent.getData()};
            }
            chooser.onReceiveValue(selected);chooser=null;
        }
        if(code==2&&result==RESULT_OK&&intent!=null){
            try{
                output=getContentResolver().openOutputStream(intent.getData());
                web.evaluateJavascript("window.rkCopy=btoa(unescape(encodeURIComponent(JSON.stringify(data))));true",v->exportChunk(0));
            }catch(Exception e){closeOutput();notice("Erro ao criar cópia.");}
        }
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(()=>{if(document.querySelector('#viewer[open]'))document.querySelector('#viewer').close();else if(document.querySelector('dialog[open]'))Array.from(document.querySelectorAll('dialog[open]')).pop().close();else if(page)go(couplePages.includes(page)?4:0);else return false;return true})()",v->{if(!"true".equals(v))finish();});
    }
    @Override protected void onDestroy(){closeOutput();web.destroy();super.onDestroy();}
}
