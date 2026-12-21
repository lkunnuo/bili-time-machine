using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
using System.Drawing;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("B站时光机")]
[assembly: AssemblyDescription("按投稿年份浏览哔哩哔哩公开视频")]
[assembly: AssemblyProduct("B站时光机")]
[assembly: AssemblyVersion("3.0.0.0")]

namespace BiliYears {
    internal static class Program {
        internal static readonly string Root =
#if CHECK
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "test-profile");
#else
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BiliYears");
#endif
        internal static byte[] Resource(string name) {
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream(name)) {
                if(stream==null) throw new FileNotFoundException(name);
                using(var memory=new MemoryStream()) {
                    stream.CopyTo(memory);
                    return memory.ToArray();
                }
            }
        }
        // The only additional managed assemblies are the official WebView2 wrappers.
        static Assembly Resolve(object sender, ResolveEventArgs e) {
            var name=new AssemblyName(e.Name).Name;
            switch(name) {
                case "Microsoft.Web.WebView2.Core":
                case "Microsoft.Web.WebView2.WinForms":
                    return Assembly.Load(Resource(name+".dll"));
                default: return null;
            }
        }
        internal static string PrepareLoader() {
            string folder=Path.Combine(Root,"WebView2-1.0.4402.50-x64");
            Directory.CreateDirectory(folder);
            string file=Path.Combine(folder,"WebView2Loader.dll");
            byte[] bytes=Resource("WebView2Loader.dll");
            if(!File.Exists(file)) {
                using(var stream=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                    stream.Write(bytes,0,bytes.Length);
            }
            if(!bytes.SequenceEqual(File.ReadAllBytes(file)))
                throw new InvalidDataException("WebView2Loader 文件与程序内的版本不符。");
            foreach(string item in new[]{"LICENSE.txt","NOTICE.txt"}) {
                string dest=Path.Combine(folder,item);
                if(!File.Exists(dest)) File.WriteAllBytes(dest,Resource(item));
            }
            return folder;
        }
        [STAThread]
        static void Main() {
            AppDomain.CurrentDomain.AssemblyResolve+=Resolve;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try { Run(); } catch(Exception ex) { Fail(ex); }
        }
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        static void Run() {
            CoreWebView2Environment.SetLoaderDllFolderPath(PrepareLoader());
            Application.Run(new Viewer());
        }
        internal static void Fail(Exception ex) {
#if CHECK
            File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"result.log"),ex.ToString()+"\n");
            Environment.ExitCode=1;
#else
            MessageBox.Show("Windows 版未能启动。可直接打开随附的「B站时光机.html」。\r\n\r\n"+
                "若电脑缺少 Microsoft Edge WebView2 运行时，请通过微软官方渠道安装。\r\n"+ex.Message,
                "B站时光机",MessageBoxButtons.OK,MessageBoxIcon.Information);
#endif
        }
    }
    internal sealed class Request {
        public string type {get;set;}
        public int request {get;set;}
        public string url {get;set;}
        public string bvid {get;set;}
        public int part {get;set;}
        public string format {get;set;}
        public string content {get;set;}
    }
    internal sealed class ReadResult {
        public object[] rows {get;set;}
        public int count {get;set;}
        public bool more {get;set;}
        public bool blocked {get;set;}
        public bool empty {get;set;}
    }
    internal sealed partial class Viewer : Form {
        const string Local="https://bili-years.invalid/index.html";
        readonly WebView2 app=new WebView2();
        readonly WebView2 results=new WebView2();
        readonly byte[] html=Program.Resource("index.html");
        readonly string readCards=Encoding.UTF8.GetString(Program.Resource("read-search.js"));
        readonly JavaScriptSerializer json=new JavaScriptSerializer { MaxJsonLength=512*1024,RecursionLimit=12 };
        CoreWebView2Environment env;
        Task launchSearch;
        long serial;
        bool full;
        FormWindowState previousState;
        Rectangle previousBounds;

        public Viewer() {
            Text="B站时光机 3.0";
            Icon=Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
            StartPosition=FormStartPosition.CenterScreen;
            AutoScaleMode=AutoScaleMode.Dpi;
            AutoScaleDimensions=new SizeF(96,96);
            Size=new Size(1440,940);
            MinimumSize=new Size(420,490);
            BackColor=Color.White;
#if CHECK
            ShowInTaskbar=false;
            Opacity=0;
#else
            WindowState=FormWindowState.Maximized;
#endif
            app.Dock=DockStyle.Fill;
            results.Dock=DockStyle.Fill;
            results.Visible=false;
            results.TabStop=false;
            Controls.Add(results);
            Controls.Add(app);
            app.BringToFront();
            Shown+=async (s,e)=>{
                try { await StartBrowser(); }
                catch(Exception ex) { if(!IsDisposed) {Program.Fail(ex);Close();} }
            };
            FormClosing+=(s,e)=>{ ++serial; mediaTimer.Stop(); };
            FormClosed+=(s,e)=>mediaTimer.Dispose();
        }
        static void Configure(CoreWebView2 b,bool local) {
            b.Settings.IsWebMessageEnabled=local;
            b.Settings.AreHostObjectsAllowed=false;
            b.Settings.AreDefaultScriptDialogsEnabled=false;
            b.Settings.IsStatusBarEnabled=false;
            b.Settings.IsPasswordAutosaveEnabled=false;
            b.Settings.IsGeneralAutofillEnabled=false;
            b.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
            b.DownloadStarting+=(s,e)=>e.Cancel=true;
            b.NewWindowRequested+=(s,e)=>{
                e.Handled=true;
                if(local && e.IsUserInitiated) OpenPublicLink(e.Uri);
            };
        }
        static bool PublicUri(string address,out Uri u) {
            return Uri.TryCreate(address,UriKind.Absolute,out u) && u.Scheme=="https" &&
                u.UserInfo=="" && u.IsDefaultPort && address.Length<2200;
        }
        static void OpenPublicLink(string address) {
            Uri u;
            if(!PublicUri(address,out u)) return;
            if(u.Host!="www.bilibili.com" && u.Host!="player.bilibili.com" &&
               u.Host!="search.bilibili.com" && u.Host!="space.bilibili.com") return;
#if !CHECK
            try { Process.Start(new ProcessStartInfo(u.AbsoluteUri){UseShellExecute=true}); }
            catch { MessageBox.Show("无法打开默认浏览器。请复制视频链接后在浏览器中打开。","B站时光机"); }
#endif
        }
        async Task StartBrowser() {
            env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Root,"Browser"),null);
            if(IsDisposed) return;
            await app.EnsureCoreWebView2Async(env);
            if(IsDisposed) return;
            var browser=app.CoreWebView2;
            Configure(browser,true);
#if CHECK
            browser.IsMuted=true;
#endif
            browser.AddWebResourceRequestedFilter("https://bili-years.invalid/*",CoreWebView2WebResourceContext.All,
                CoreWebView2WebResourceRequestSourceKinds.All);
            browser.WebResourceRequested+=(s,e)=>{
                bool isDocument=e.Request.Uri==Local && e.Request.Method=="GET";
                e.Response=env.CreateWebResourceResponse(new MemoryStream(isDocument?html:new byte[0],false),
                    isDocument?200:404,isDocument?"OK":"Not Found",
                    "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer");
            };
            browser.NavigationStarting+=(s,e)=>{
                if(e.Uri==Local) { ++serial; return; }
                e.Cancel=true;
                if(e.IsUserInitiated) OpenPublicLink(e.Uri);
            };
            browser.ContainsFullScreenElementChanged+=(s,e)=>Fullscreen(browser.ContainsFullScreenElement);
            browser.WebMessageReceived+=OnMessage;
            RegisterMedia(browser);
#if CHECK
            browser.NavigationCompleted+=Verify;
#endif
            browser.Navigate(Local);
        }
        void Fullscreen(bool value) {
            if(full==value) return;
            full=value;
            if(value) {
                previousState=WindowState;
                previousBounds=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
                Rectangle screen=Screen.FromControl(this).Bounds;
                WindowState=FormWindowState.Normal;
                FormBorderStyle=FormBorderStyle.None;
                Bounds=screen;
            } else {
                FormBorderStyle=FormBorderStyle.Sizable;
                Bounds=previousBounds;
                WindowState=previousState;
            }
        }
        static bool CheckSearch(string address) {
            Uri u;
            if(!PublicUri(address,out u) || u.Host!="search.bilibili.com" || u.AbsolutePath!="/video" || u.Fragment!="") return false;
            var q=HttpUtility.ParseQueryString(u.Query);
            var keys=new[]{"keyword","order","page","o","pubtime_begin_s","pubtime_end_s"};
            if(!q.AllKeys.All(k=>keys.Contains(k) && q.GetValues(k).Length==1)) return false;
            if(string.IsNullOrWhiteSpace(q["keyword"]) || q["keyword"].Length>80 ||
               !new[]{"totalrank","click","pubdate","dm","stow"}.Contains(q["order"])) return false;
            long from,to;
            int page;
            if(!Int64.TryParse(q["pubtime_begin_s"],out from) || !Int64.TryParse(q["pubtime_end_s"],out to) ||
               from<1230739200L || to>4102444799L || to<from) return false;
            if(q["page"]!=null && (!Int32.TryParse(q["page"],out page) || page<1 || page>50 ||
               q["o"]!=((page-1)*42).ToString())) return false;
            return true;
        }
        async Task InitializeResults() {
            await results.EnsureCoreWebView2Async(env);
            if(IsDisposed) return;
            var b=results.CoreWebView2;
            Configure(b,false);
            b.IsMuted=true;
            b.NavigationStarting+=(s,e)=>{
                Uri u;
                if(!PublicUri(e.Uri,out u) || u.Host!="search.bilibili.com") e.Cancel=true;
            };
        }
        void Reply(int id,string status,ReadResult read=null) {
            if(IsDisposed || app.CoreWebView2==null || app.CoreWebView2.Source!=Local) return;
            string message=json.Serialize(new{request=id,status=status,
                rows=read==null?null:read.rows,more=read!=null && read.more,count=read==null?0:read.count});
            app.CoreWebView2.PostWebMessageAsJson(message);
#if CHECK
            CheckResponse(message);
#endif
        }
        async void OnMessage(object sender,CoreWebView2WebMessageReceivedEventArgs args) {
            if(IsDisposed || args.Source!=Local || app.CoreWebView2.Source!=Local) return;
            Request msg;
            try{
                string raw=args.TryGetWebMessageAsString();
                if(raw.Length>16*1024*1024) return;
                var reader=raw.Length<=4096?json:new JavaScriptSerializer{MaxJsonLength=16*1024*1024,RecursionLimit=4};
                msg=reader.Deserialize<Request>(raw);
                if(msg!=null && msg.type=="export") { SaveDocument(msg);return; }
                if(raw.Length>4096) return;
                if(msg!=null && msg.type=="watch") { ObserveVideo(msg);return; }
                if(msg==null || msg.type!="search" || !CheckSearch(msg.url)) return;
            }catch{return;}
            long token=++serial;
            try {
                await Task.Delay(320);
                if(IsDisposed || token!=serial) return;
                if(launchSearch==null) launchSearch=InitializeResults();
                await launchSearch;
                if(IsDisposed || token!=serial) return;
                await SearchPage(msg,token);
            } catch(Exception ex) {
                Debug.WriteLine(ex.GetType().Name);
#if CHECK
                CheckLog(ex.ToString());
#endif
                if(launchSearch!=null && launchSearch.IsFaulted) launchSearch=null;
                if(!IsDisposed && token==serial) Reply(msg.request,"error");
            }
        }
        async Task SearchPage(Request msg,long token) {
            var b=results.CoreWebView2;
            var loaded=new TaskCompletionSource<bool>();
            ulong? navigation=null;
            EventHandler<CoreWebView2NavigationStartingEventArgs> start=(s,e)=>{
                if(!e.IsRedirected && e.Uri==msg.url) navigation=e.NavigationId;
            };
            EventHandler<CoreWebView2DOMContentLoadedEventArgs> ready=(s,e)=>{
                if(navigation==e.NavigationId) loaded.TrySetResult(true);
            };
            EventHandler<CoreWebView2NavigationCompletedEventArgs> done=(s,e)=>{
                if(navigation==e.NavigationId) loaded.TrySetResult(e.IsSuccess);
            };
            b.NavigationStarting+=start;
            b.DOMContentLoaded+=ready;
            b.NavigationCompleted+=done;
            try {
                b.Navigate(msg.url);
                await Task.WhenAny(loaded.Task,Task.Delay(19500));
                if(IsDisposed || token!=serial) return;
                if(!loaded.Task.IsCompleted || !loaded.Task.Result) {Reply(msg.request,"error");return;}
                int previous=-1;
                for(int i=0;i<14;i++){
                    await Task.Delay(i==0?80:440);
                    if(IsDisposed || token!=serial) return;
                    Uri current;
                    if(!PublicUri(b.Source,out current) || current.Host!="search.bilibili.com") break;
                    string raw=await b.ExecuteScriptAsync(readCards);
                    if(IsDisposed || token!=serial) return;
                    var read=json.Deserialize<ReadResult>(raw);
                    if(read==null) continue;
                    if(read.blocked){Reply(msg.request,"verify");return;}
                    // Sparse searches may render their first card before the rest.
                    // Wait one stable pass for short pages instead of publishing a partial grid.
                    if(read.rows!=null && (read.rows.Length>=40 || (read.rows.Length>0 && read.rows.Length==previous) ||
                       (i>3 && (read.empty||read.count>0)))){
                        Reply(msg.request,"ok",read);return;
                    }
                    previous=read.rows==null?-1:read.rows.Length;
                }
                Reply(msg.request,"error");
            } finally {
                if(!IsDisposed){
                    b.NavigationStarting-=start;
                    b.DOMContentLoaded-=ready;
                    b.NavigationCompleted-=done;
                }
            }
        }
    }
}
