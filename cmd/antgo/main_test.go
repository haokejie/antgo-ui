package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
)

func TestGenerateForApplication(t *testing.T) {
	if testing.Short() {
		t.Skip("compiles a separate Go module")
	}
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	modulePath := reflect.TypeFor[antgo.App]().PkgPath()
	app := t.TempDir()
	t.Chdir(app)
	t.Setenv("GOWORK", "off")
	t.Setenv("GOPROXY", "off")
	t.Setenv("GOTOOLCHAIN", "local")
	t.Setenv("PATH", filepath.Join(runtime.GOROOT(), "bin"))
	t.Setenv("CGO_ENABLED", "0")
	t.Setenv("GOFLAGS", "")
	write := func(name, contents string) {
		t.Helper()
		if err := os.WriteFile(name, []byte(contents), 0644); err != nil {
			t.Fatal(err)
		}
	}
	runGo := func(args ...string) {
		t.Helper()
		out, err := exec.Command("go", args...).CombinedOutput()
		if err != nil {
			t.Fatalf("go %s: %v\n%s", strings.Join(args, " "), err, out)
		}
	}
	write("go.mod", fmt.Sprintf("module example.org/consumer\n\ngo 1.26.0\n\nreplace %s => %q\n", modulePath, filepath.ToSlash(root)))
	if err := os.MkdirAll("cmd/web", 0755); err != nil {
		t.Fatal(err)
	}
	write("cmd/web/main.go", fmt.Sprintf(`package main
import (
 antgo %q
 "net/http/httptest"
 "regexp"
 "strings"
 %q
)
var app, err = antgo.New(antgo.Options{})
func main(){
 if err!=nil{panic(err)}
 var html strings.Builder
 if err:=app.Document(antgo.PageProps{},button.New(button.Props{},antgo.Text("Test"))).Render(httptest.NewRequest("GET","/",nil).Context(),&html);err!=nil{panic(err)}
 if !strings.Contains(html.String(),"<button"){panic("missing SSR")}
 seen:=map[string]bool{}
 for _,m:=range regexp.MustCompile("(?:src|href)=\"([^\"]+\\.(css|js))\"").FindAllStringSubmatch(html.String(),-1){
  w:=httptest.NewRecorder()
  app.Assets().ServeHTTP(w,httptest.NewRequest("GET",m[1],nil))
  if w.Code!=200||w.Body.Len()==0{panic("missing "+m[1])}
  seen[m[2]]=true
 }
 if !seen["css"]||!seen["js"]{panic("missing resources")}
}
`, modulePath, modulePath+"/components/button"))
	runGo("get", "-tool", modulePath+"/cmd/antgo")
	runGo("tool", "antgo", "generate", "./cmd/web")
	runGo("build", "-o", "web.exe", "./cmd/web")
	if err := os.Rename("cmd", "removed"); err != nil {
		t.Fatal(err)
	}
	if out, err := exec.Command(filepath.Join(app, "web.exe")).CombinedOutput(); err != nil {
		t.Fatalf("standalone application: %v\n%s", err, out)
	}
}
