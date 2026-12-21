using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace BiliYears {
    internal sealed class PlaybackState {
        public string bvid {get;set;}
        public int part {get;set;}
        public double time {get;set;}
        public double length {get;set;}
        public bool ended {get;set;}
    }
    internal sealed partial class Viewer {
        // Only read standard HTMLMediaElement properties from the active official
        // player. No media requests, cookies or user account data are inspected.
        const string StatusScript=@"(()=>{
            if(location.origin!=='https://player.bilibili.com'||location.pathname!=='/player.html') return null;
            const v=document.querySelector('video');
            if(!v || !Number.isFinite(v.duration) || !v.duration || !Number.isFinite(v.currentTime))return null;
            const q=new URLSearchParams(location.search);
            return {bvid:q.get('bvid'),part:Number(q.get('p')||1),
                    time:v.currentTime,length:v.duration,ended:v.ended};
        })()";
        readonly Timer mediaTimer=new Timer {Interval=1050};
        CoreWebView2Frame activeFrame;
        Request observed;
        bool reading, saving;
        void RegisterMedia(CoreWebView2 browser){
            browser.FrameCreated+=(s,e)=>{
                var frame=e.Frame;
                activeFrame=frame;
                frame.Destroyed+=(sender,args)=>{
                    if(activeFrame==frame) activeFrame=null;
                };
            };
            browser.NavigationStarting+=(s,e)=>{
                if(e.Uri==Local) { observed=null;mediaTimer.Stop(); }
            };
            mediaTimer.Tick+=MonitorMedia;
        }
        void ObserveVideo(Request r){
            observed=null;
            mediaTimer.Stop();
            if(r.request<=0 || r.part<1 || r.part>10000 || String.IsNullOrEmpty(r.bvid) ||
               !Regex.IsMatch(r.bvid,@"\ABV[A-Za-z0-9]{10}\z")) return;
            observed=r;
            mediaTimer.Start();
        }
        async void MonitorMedia(object sender,EventArgs e){
            var watch=observed;
            var frame=activeFrame;
            if(reading || IsDisposed || watch==null || frame==null) return;
            reading=true;
            try{
                if(frame.IsDestroyed()!=0) return;
                string raw=await frame.ExecuteScriptAsync(StatusScript);
                if(IsDisposed || Disposing || frame!=activeFrame || watch!=observed ||
                   app.CoreWebView2==null || app.CoreWebView2.Source!=Local || raw=="null" || raw.Length>1024) return;
                var v=json.Deserialize<PlaybackState>(raw);
                if(v==null || v.bvid!=watch.bvid || v.part!=watch.part || v.time<0 ||
                   v.time>v.length+2 || v.length<=0 || v.length>10000000) return;
                app.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {
                    type="progress",request=watch.request,bvid=v.bvid,part=v.part,
                    time=v.time,length=v.length,ended=v.ended
                }));
                if(v.ended) mediaTimer.Stop();
            } catch(Exception) {
                // Frames may disappear at any point during a switch or close.
            } finally {reading=false;}
        }
        void ExportStatus(string message){
            if(!IsDisposed && app.CoreWebView2!=null && app.CoreWebView2.Source==Local)
                app.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{type="export",message=message}));
        }
        void SaveDocument(Request r){
            if(saving || String.IsNullOrEmpty(r.content) || (r.format!="csv" && r.format!="json")) return;
            bool csv=r.format=="csv";
            if(csv?!r.content.StartsWith("\"投稿日期\",\"标题\",",StringComparison.Ordinal):
                   !r.content.StartsWith("{\"format\":\"bili-years\",",StringComparison.Ordinal)) return;
            saving=true;
            try{
                string dest;
#if CHECK
                dest=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"sample."+r.format);
#else
                using(var dialog=new SaveFileDialog()){
                    dialog.Filter=csv?"CSV 表格 (*.csv)|*.csv":"时光机备份 (*.json)|*.json";
                    dialog.Title=csv?"导出视频清单":"导出本机备份";
                    dialog.FileName="B站时光机-"+(csv?"片单":"本机备份")+"-"+DateTime.Now.ToString("yyyy-MM-dd")+"."+r.format;
                    dialog.DefaultExt=r.format;
                    dialog.OverwritePrompt=true;
                    dialog.AddExtension=true;
                    dialog.RestoreDirectory=true;
                    if(dialog.ShowDialog(this)!=DialogResult.OK) return;
                    dest=dialog.FileName;
                }
#endif
                if(!String.Equals(Path.GetExtension(dest),"."+r.format,StringComparison.OrdinalIgnoreCase)){
                    ExportStatus("请保持文件的 ."+r.format+" 扩展名。");return;
                }
                File.WriteAllText(dest,r.content,new UTF8Encoding(csv));
                ExportStatus(csv?"当前结果已导出":"备份已保存");
            } catch(Exception){ ExportStatus("保存失败，请检查目录权限和磁盘空间。"); }
            finally {saving=false;}
        }
    }
}
