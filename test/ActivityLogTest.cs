using System; using System.IO; using System.Collections.Generic; using System.Linq;
static class T { static int ko=0; static void Eq(string n, object a, object b){ if(!a.Equals(b)){ko++;Console.WriteLine("FAIL "+n+": "+a+" expected "+b);} }
 static string f; static string ts(int s){return DateTime.UtcNow.AddSeconds(-s).ToString("yyyy-MM-ddTHH:mm:ss.fffZ");}
 static void W(string l){ File.AppendAllText(f,l.Replace('\'','"')+"\n"); }
 static void Call(string id,string n,string inp,int ago){ W("{'type':'call-started','timestamp':'"+ts(ago)+"','toolUseId':'"+id+"','name':'"+n+"','input':"+inp+"}"); }
 static void Res(string id,bool err,string extra){ W("{'parentUuid':'x','isSidechain':false,'type':'user','message':{'role':'user','content':[{'type':'tool_result','tool_use_id':'"+id+"','content':'x','is_error':"+(err?"true":"false")+"}]},'timestamp':'"+ts(5)+"'"+extra+"}"); }
 static int Main(string[] a){
  var c=new Dictionary<string,Act>{{"ssh myserver 'docker ps'",Act.Server},{"cd x && scp a b:/c",Act.Server},{"git push origin main",Act.GitHub},{"git -C /x commit -m 'ssh fix'",Act.GitHub},{"git status",Act.Command},{"gh repo list",Act.GitHub},{"python -m pytest -q",Act.Test},{"node test_hud.mjs",Act.Test},{"python verify_numbers.py",Act.Test},{"npm run test",Act.Test},{"echo ssh",Act.Command},{"ls latest.py",Act.Command},{"cat <<'E' > a.txt\ngit push\nssh x\nE\nls",Act.Command},{"python - <<'E'\nimport oracledb\nE",Act.Data},{"curl -s http://x",Act.Search},{"python - <<'E'\nfrom playwright.sync_api import x\nE",Act.Browser},{"for h in a b; do ssh $h ls; done",Act.Server}};
  foreach(var k in c) Eq(k.Key,ActivityLog.Shell(k.Key),k.Value);
  foreach(var k in new Dictionary<string,Act>{{"WebSearch",Act.Search},{"mcp__playwright__browser_click",Act.Browser},{"mcp__claude-in-chrome__navigate",Act.Browser},{"mcp__brave-search__brave_web_search",Act.Search},{"mcp__gmail__gmail_send",Act.Mail},{"mcp__gcal__gcal_create",Act.Calendar},{"mcp__claude_ai_Google_Calendar__list_events",Act.Calendar},{"mcp__oracle-db__query",Act.Data},{"mcp__filesystem__read_file",Act.Read},{"Edit",Act.Write},{"Agent",Act.Agents}}) Eq(k.Key,ActivityLog.Tool(k.Key,null),k.Value);
  f=Path.Combine(a[0],"fake.jsonl"); File.WriteAllText(f,""); var r=new ActivityLog(null,f,DateTime.UtcNow.AddHours(-1));
  r.Read(false);Eq("idle",r.Now,Act.Idle); r.Read(true);Eq("think",r.Now,Act.Think);
  Call("1","WebSearch","{}",3);r.Read(true);Eq("search",r.Now,Act.Search); Res("1",false,"");r.Read(true);Eq("finished",r.Now,Act.Think);
  Call("2","Bash","{'command':'sleep 90'}",70);r.Read(true);Eq("slow",r.Now,Act.Slow);Res("2",false,"");
  Call("3","AskUserQuestion","{}",300);r.Read(true);Eq("question",r.Now,Act.Waiting);r.Read(false);Eq("question while idle",r.Now,Act.Waiting);Res("3",false,"");r.Read(true);Eq("answered",r.Now,Act.Think);
  for(int i=0;i<3;i++){Call("e"+i,"Bash","{'command':'x'}",6);Res("e"+i,true,"");} r.Read(true);Eq("errors",r.Now,Act.Error);Call("ok","Read","{}",1);Res("ok",false,"");r.Read(true);Eq("errors reset",r.Errors,0);
  Call("b","Bash","{'command':'python a.py'}",6);Res("b",false,",'toolUseResult':{'backgroundTaskId':'bg1'}");Call("g","Agent","{}",6);Res("g",false,",'toolUseResult':{'status':'async_launched','agentId':'ag1'}");r.Read(true);Eq("bg 2",r.Background.Count,2);Eq("bg script",r.Background["bg1"].Kind,Bg.Script);Eq("bg agent",r.Background["ag1"].Kind,Bg.Agent);
  Directory.CreateDirectory(Path.Combine(a[0],"fake","subagents"));File.WriteAllText(Path.Combine(a[0],"fake","subagents","agent-ag1.jsonl"),"{\"type\":\"tool_use\",\"id\":\"z\",\"name\":\"WebSearch\"}\n");r.Read(true);Eq("agent on the web",r.Background["ag1"].Kind,Bg.Web);
  W("{'type':'queue-operation','operation':'enqueue','content':'<task-notification>\\n<task-id>bg1</task-id>\\n<status>completed</status>'}");Call("s","TaskStop","{'task_id':'ag1'}",1);r.Read(true);Eq("bg closed",r.Background.Count,0);
  Call("i","Bash","{'command':'x'}",2);r.Read(false);Eq("interrupted",r.Now,Act.Idle);
  File.AppendAllText(f,"{\"type\":\"call-started\",\"toolUseId\":\"m\",\"na");r.Read(true);File.AppendAllText(f,"me\":\"Write\",\"input\":{}}\nbroken{{{\n");r.Read(true);Eq("half-written line",r.Now,Act.Write);
  Console.WriteLine("activity log tests done, failures: "+ko); return ko; } }
