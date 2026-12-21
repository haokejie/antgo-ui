package breadcrumbdemo

const BreadcrumbExample = `breadcrumb.New(breadcrumb.Props{
    Items: []breadcrumb.ItemType{
        {Title: "首页", Href: option.Some("#home")},
        {Title: "项目", Href: option.Some("#projects")},
        {Title: "当前页面"},
    },
})`
