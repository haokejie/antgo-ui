package main

import (
	"bytes"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"

	"github.com/haokejie/antgo-ui/internal/codegen"
)

func TestGenerateForApplication(t *testing.T) {
	if testing.Short() {
		t.Skip("compiles a separate Go module")
	}
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	modulePath := strings.TrimSuffix(reflect.TypeFor[codegen.Generator]().PkgPath(), "/internal/codegen")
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
`, "example.org/consumer/internal/antgo", "example.org/consumer/internal/antgo/components/button"))
	runGo("get", "-tool", modulePath+"/cmd/antgo")
	if err := os.Chdir("cmd/web"); err != nil {
		t.Fatal(err)
	}
	runGo("tool", "antgo", "generate")
	if err := os.Chdir(app); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat("internal/antgo/internal/webdeps"); !os.IsNotExist(err) {
		t.Fatalf("unexpected compiler dependencies in generated app: %v", err)
	}
	manifest := func() []byte {
		t.Helper()
		data, err := os.ReadFile("internal/antgo/.antgo.json")
		if err != nil {
			t.Fatal(err)
		}
		return data
	}
	first := manifest()
	t.Setenv("ANTGO_OFFLINE", "1")
	runGo("tool", "antgo", "generate")
	if !bytes.Equal(first, manifest()) {
		t.Fatal("offline regeneration changed the application")
	}
	t.Setenv("ANTGO_CACHE_DIR", t.TempDir())
	out, err := exec.Command("go", "tool", "antgo", "generate").CombinedOutput()
	if err == nil || !bytes.Contains(out, []byte("ANTGO_OFFLINE")) {
		t.Fatalf("expected an offline cache miss, got %v: %s", err, out)
	}
	if !bytes.Equal(first, manifest()) {
		t.Fatal("cache miss replaced the previous application")
	}
	entries, err := os.ReadDir("internal")
	if err != nil || len(entries) != 1 || entries[0].Name() != "antgo" {
		t.Fatalf("unexpected internal directory: %v, %v", entries, err)
	}
	runGo("build", "-mod=readonly", "./internal/antgo/...")
	runGo("build", "-o", "web.exe", "./cmd/web")
	if err := os.Rename("internal", "removed"); err != nil {
		t.Fatal(err)
	}
	if out, err := exec.Command(filepath.Join(app, "web.exe")).CombinedOutput(); err != nil {
		t.Fatalf("standalone application: %v\n%s", err, out)
	}
}
