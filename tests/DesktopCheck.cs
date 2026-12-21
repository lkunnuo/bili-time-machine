// Compiled only by tools/windows.ps1 -Check, into a separate non-distributed build.
using System;
using System.IO;
using System.Threading.Tasks;
using System.Linq;
using System.Collections.Generic;
using Microsoft.Web.WebView2.Core;
namespace BiliYears {
    internal sealed partial class Viewer {
        string testDir=AppDomain.CurrentDomain.BaseDirectory;
        TaskCompletionSource<string> searchResult;
        bool verifying;
        CoreWebView2Frame player;
        void CheckLog(string text) {
            File.AppendAllText(Path.Combine(testDir,"result.log"),DateTime.UtcNow.ToString("HH:mm:ss")+" "+text+"\n");
        }
        void CheckResponse(string message) {
            if(searchResult!=null) searchResult.TrySetResult(message);
        }
        async Task CheckRange(string command,string start,string end,bool mayBeEmpty=false) {
            searchResult=new TaskCompletionSource<string>();
            await app.CoreWebView2.ExecuteScriptAsync(command);
            await Task.WhenAny(searchResult.Task,Task.Delay(31000));
            if(!searchResult.Task.IsCompleted) throw new Exception("No period reply.");
            var message=searchResult.Task.Result;
            var result=json.Deserialize<ReadResult>(message);
            if(!message.Contains("\"status\":\"ok\"") || result.rows==null || (!result.rows.Any() && !mayBeEmpty))
                throw new Exception("No confirmed posts in selected period: "+message);
            if(result.rows.Any()){
                var dates=result.rows.Select(r=>(string)((Dictionary<string,object>)r)["date"]).ToArray();
                CheckLog("Source date range: "+dates.Min()+" to "+dates.Max()+", "+dates.Length+" cards");
            } else CheckLog("Bilibili returned an explicit empty result page");
            await Task.Delay(650);
            var rendered=await app.CoreWebView2.ExecuteScriptAsync("Array.from(document.querySelectorAll('#grid time'), t=>t.dateTime)");
            var visible=json.Deserialize<string[]>(rendered);
            if(visible.Length==0 || visible.Any(d=>String.CompareOrdinal(d,start)<0 || String.CompareOrdinal(d,end)>0))
                throw new Exception("Displayed dates outside "+start+" to "+end+": "+rendered);
            CheckLog("Visible dates in "+start+" to "+end+" verified");
        }
        async Task RunQuery(string query) {
            searchResult=new TaskCompletionSource<string>();
            CheckLog("Searching "+query);
            await app.CoreWebView2.ExecuteScriptAsync(
                "document.querySelector('#keyword').value="+json.Serialize(query)+"; document.querySelector('#find').requestSubmit()");
            await Task.WhenAny(searchResult.Task,Task.Delay(32000));
            if(!searchResult.Task.IsCompleted) throw new Exception("No reply.");
            string message=searchResult.Task.Result;
            CheckLog(message.Substring(0,Math.Min(message.Length,320)));
            await Task.Delay(850);
            string report=await app.CoreWebView2.ExecuteScriptAsync(
                "JSON.stringify([document.querySelector('#notice').textContent,document.querySelector('#list-count').textContent,document.querySelector('#grid .video-title')?.textContent,[...document.querySelectorAll('#grid time')].every(x=>x.dateTime.startsWith('2017-'))])");
            CheckLog(report);
            using(var f=File.Create(Path.Combine(testDir,"search-desktop.png")))
                await app.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
            if(message.IndexOf("\"status\":\"ok\"")<0 || !message.Contains("\"date\":\"2017-") || !report.Contains("true"))
                throw new Exception("Live search not verified");
            var page1=json.Deserialize<ReadResult>(message);
            var ids=new HashSet<string>(page1.rows.Select(t=>(string)((Dictionary<string,object>)t)["bvid"]));
            CheckLog("First page: "+ids.Count+" distinct BVs. More: "+page1.more);
            if(!page1.more) return;
            searchResult=new TaskCompletionSource<string>();
            await app.CoreWebView2.ExecuteScriptAsync("document.querySelector('#live-more').click()");
            await Task.WhenAny(searchResult.Task,Task.Delay(31000));
            if(!searchResult.Task.IsCompleted) throw new Exception("Second page timed out");
            var page2=json.Deserialize<ReadResult>(searchResult.Task.Result);
            if(page2.rows==null || page2.rows.Length==0) throw new Exception("Second page was not available");
            int newCount=page2.rows.Count(t=>!ids.Contains((string)((Dictionary<string,object>)t)["bvid"]));
            CheckLog("New BVs on second page: "+newCount);
            if(newCount==0) throw new Exception("Second page repeated the first page");
            await Task.Delay(2600);
            using(var f=File.Create(Path.Combine(testDir,"search-more.png")))
                await app.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
        }
        async Task CheckPlayback(){
            app.CoreWebView2.FrameCreated+=(s,e)=>{player=e.Frame;};
            await app.CoreWebView2.ExecuteScriptAsync("document.querySelector('#home').click();document.querySelector('[data-key=\"BV1Sx41117dD\"] .video-link').click();");
            CheckLog("Opened player");
            bool ok=false;
            for(int i=0;i<35;i++){
                await Task.Delay(1600);
                if(player==null || player.IsDestroyed()!=0) continue;
                try {
                    var status=await player.ExecuteScriptAsync("(()=>{const v=document.querySelector('video');return v ? [v.readyState,v.duration,v.currentTime,!v.paused&&v.currentTime>1] : null})()");
                    CheckLog("Video state: "+status);
                    if(status.EndsWith("true]")) {ok=true;break;}
                }catch(Exception e) { CheckLog(e.Message); }
            }
            using(var f=File.Create(Path.Combine(testDir,"desktop-watch.png")))
                await app.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
            if(!ok) throw new Exception("Could not confirm WebView2 playback.");
            var web=app.CoreWebView2;
            await Task.Delay(4300);
            var progress=await web.ExecuteScriptAsync("JSON.parse(localStorage.getItem('bili-years.1.progress')||'{}').BV1Sx41117dD?.time||0");
            CheckLog("First saved position: "+progress);
            await web.ExecuteScriptAsync("document.querySelector('#watch .close').click()");
            await Task.Delay(450);
            if(int.Parse(progress)<3) throw new Exception("No resume data");
            await web.ExecuteScriptAsync("document.querySelector('[data-key=\"BV1Sx41117dD\"] .video-link').click()");
            await Task.Delay(800);
            var src=await web.ExecuteScriptAsync("document.querySelector('#screen iframe').src");
            CheckLog("Resumed URL: "+src);
            if(!src.Contains("t="+progress)) throw new Exception("No t= for resume");
            await web.ExecuteScriptAsync("if(!document.querySelector('#autonext').checked)document.querySelector('#autonext').click()");
            bool jumped=false;
            // Give the replay the same network budget as the first start.
            for(int i=0;i<56;i++){
                await Task.Delay(1000);
                if(player==null || player.IsDestroyed()!=0) continue;
                var time=await player.ExecuteScriptAsync("(()=>{const v=document.querySelector('video');if(!v||v.readyState<2||v.paused)return 0;const s=v.currentTime;if(s>="+progress+")v.currentTime=v.duration-1.8;return s})()");
                if(time!="0" && time!="null") CheckLog("Real resumed position: "+time);
                else if(i%6==5) CheckLog("Waiting for resumed video: "+await player.ExecuteScriptAsync(
                    "(()=>{const v=document.querySelector('video');return v?[v.readyState,v.paused,v.currentTime,v.error?.code]:null})()"));
                double actual;
                if(double.TryParse(time,System.Globalization.NumberStyles.Float,System.Globalization.CultureInfo.InvariantCulture,out actual)
                    && actual>=int.Parse(progress)) {jumped=true;break;}
            }
            if(!jumped) {
                using(var f=File.Create(Path.Combine(testDir,"resume-check.png")))
                    await app.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
                throw new Exception("The real video did not resume playing");
            }
            bool advanced=false;
            for(int i=0;i<18;i++){
                await Task.Delay(1000);
                var next=await web.ExecuteScriptAsync("document.querySelector('#visit').href");
                if(next.Contains("BV1Zs411b7ZL")) {advanced=true;break;}
            }
            await web.ExecuteScriptAsync("if(document.querySelector('#autonext').checked)document.querySelector('#autonext').click();document.querySelector('#watch .close').click()");
            if(!advanced) throw new Exception("Automatic advance on ended not confirmed");
            CheckLog("Auto advanced to next same-year video");
            await Task.Delay(500);
            var history=await web.ExecuteScriptAsync(
                "(()=>{if(document.querySelector('#watch').open||document.querySelector('#screen iframe'))return false;"+
                "document.querySelector('#history').click();const ids=[...document.querySelectorAll('#grid article')].map(e=>e.dataset.key);"+
                "const ok=ids.includes('BV1Sx41117dD')&&ids.includes('BV1Zs411b7ZL')&&[...document.querySelectorAll('#grid time')].every(e=>e.dateTime.startsWith('2017-'));"+
                "document.querySelector('#home').click();return ok})()");
            if(history!="true") throw new Exception("Close and same-year history were not confirmed.");
            CheckLog("Closed player removed iframe, both entries in selected year history");
        }
        async Task CheckExport(){
            await app.CoreWebView2.ExecuteScriptAsync("document.querySelector('#options').click();document.querySelector('#tab-data').click();document.querySelector('#export-csv').click();document.querySelector('#export-backup').click();document.querySelector('#settings .close').click()");
            await Task.Delay(1000);
            var dir=AppDomain.CurrentDomain.BaseDirectory;
            var csv=File.ReadAllText(Path.Combine(dir,"sample.csv"));
            var saved=File.ReadAllText(Path.Combine(dir,"sample.json"));
            if(!csv.Contains("BV1Sx41117dD") || !csv.Contains("2017-02-10") ||
               !saved.StartsWith("{\"format\":\"bili-years\",") || !saved.Contains("BV1Sx41117dD"))
                throw new Exception("Export data check failed");
            CheckLog("Exported CSV and JSON verified");
        }
        async void Verify(object sender, CoreWebView2NavigationCompletedEventArgs e) {
            if(verifying) return;
            verifying=true;
            try {
                CheckLog("Loaded: "+app.CoreWebView2.Source+" "+e.IsSuccess);
                await Task.Delay(850);
                string report=await app.CoreWebView2.ExecuteScriptAsync(
                    "document.querySelector('.year-stop[data-year=\"2017\"]').click();document.querySelector('#home').click();document.querySelectorAll('#grid article').length");
                CheckLog("Initial cards: "+report);
                var headline=await app.CoreWebView2.ExecuteScriptAsync(
                    "(()=>{const panel=document.querySelector('#spotlight'),link=document.querySelector('#slide-link');"+
                    "if(!panel||!link||!link.dataset.date.startsWith('2017-')||panel.hidden)return false;"+
                    "const before=link.dataset.key;document.querySelector('#slide-next').click();"+
                    "const changed=before!==link.dataset.key&&link.dataset.date.startsWith('2017-');"+
                    "document.querySelector('#slide-back').click();return changed&&before===link.dataset.key})()");
                if(headline!="true") throw new Exception("The opening year or carousel controls were incorrect.");
                CheckLog("Year-matched carousel and both directions verified");
                await Task.Delay(500);
                if(report=="null" || report=="0") throw new Exception("Missing UI");
                using(var f=File.Create(Path.Combine(testDir,"desktop.png")))
                    await app.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
                try {await CheckPlayback();} catch(Exception ex) { Program.Fail(ex); }
                await Task.Delay(700);
                await app.CoreWebView2.ExecuteScriptAsync("if(document.querySelector('#watch').open)document.querySelector('#watch').close()");
                await CheckExport();
                await RunQuery("17年 鬼畜");
                await CheckRange("document.querySelector('#month-button').click();document.querySelectorAll('#choices button')[3].click()",
                    "2017-03-01","2017-03-31");
                await CheckRange("document.querySelector('#year-button').click();document.querySelector('#from-year').value='2015';document.querySelector('#to-year').value='2017';document.querySelector('#apply-years').click()",
                    "2015-01-01","2017-12-31");
                await CheckRange("document.querySelector('#keyword').value='2017-03-09~2017-03-22 鬼畜';document.querySelector('#find').requestSubmit()",
                    "2017-03-09","2017-03-22");
                await CheckRange("document.querySelector('#keyword').value='2017-03-09~2017-03-22 我的世界';document.querySelector('#find').requestSubmit()",
                    "2017-03-09","2017-03-22",true);
                var matching=await app.CoreWebView2.ExecuteScriptAsync("Array.from(document.querySelectorAll('#grid h3'),e=>e.textContent)");
                var titles=json.Deserialize<string[]>(matching);
                CheckLog("Minecraft visible keyword matches: "+titles.Length);
                if(titles.Length<5 || titles.Any(t=>!t.Contains("我的世界") && !t.ToLowerInvariant().Contains("minecraft")))
                    throw new Exception("Unexpected unrelated or missing search results: "+matching);
                if(Environment.ExitCode==0) CheckLog("Passed");
            } catch(Exception ex) {
                Program.Fail(ex);
            } finally {
                Close();
            }
        }
    }
}
