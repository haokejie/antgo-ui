// Ant Design 6.6.7 Breadcrumb getPath/getBreadcrumbName; trusted SSR data only.
globalThis.AntgoBreadcrumb = {
  path(params, path) {
    if (path === undefined) return path;
    let mergedPath = (path || "").replace(/^\//, "");
    Object.keys(params).forEach((key) => {
      mergedPath = mergedPath.replace(`:${key}`, params[key]);
    });
    return mergedPath;
  },
  name(params, title) {
    if (title === undefined || title === null || title === false || title === "") return null;
    // The pinned isPlainObject means any non-null object, including arrays.
    if (typeof title === "object") return title;
    return String(title).replace(new RegExp(`:(${Object.keys(params).join("|")})`, "g"),
      (replacement, key) => params[key] || replacement);
  },
};
