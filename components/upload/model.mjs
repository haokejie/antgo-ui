import { pickAttrs } from "../../internal/browser/shared/attributes.mjs";
import { classes as joinClasses } from "../../internal/browser/shared/classes.mjs";
import {
  evaluateExpression,
  validateExpression,
} from "../../internal/browser/shared/expression.ts";
import { mergeClassNames, mergeStyles, resolveStyleOrClass } from "../message/model.mjs";

const flushSync = (callback) => callback();
export const node = (type, props, ...children) => ({
  __uploadNode: true,
  type,
  props: {
    ...props,
    ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}),
  },
});
const isNode = (value) => !!value && typeof value === "object" && value.__uploadNode === true;
const viewOps = {
  createElement: node,
  Fragment: "Fragment",
  isValidElement: isNode,
  useMemo: (callback) => callback(),
  useEffect: () => {},
  useRef: (value) => ({ current: value }),
  useImperativeHandle: () => {},
};
const cloneElement = (element, patch) =>
  isNode(element)
    ? {
        ...element,
        props: {
          ...element.props,
          ...(typeof patch === "function" ? patch(element.props) : patch),
        },
      }
    : element;
const RcUpload = "RcUpload",
  Upload = "Upload",
  UploadList = "UploadList",
  ListItem = "ListItem",
  CSSMotion = "CSSMotion",
  CSSMotionList = "CSSMotionList",
  Button = "Button",
  Progress = "Progress",
  Tooltip = "Tooltip";
const isFunction = (val) => {
  return typeof val === "function";
};
const isString = (val) => {
  return typeof val === "string";
};
const isPlainObject = (val) => {
  return val !== null && typeof val === "object";
};
const isTransitionEvent = (event) => {
  return isPlainObject(event) && "propertyName" in event && isString(event.propertyName);
};
function isNonNullable(value) {
  return value !== undefined && value !== null;
}
function isReactRenderable(value) {
  return isNonNullable(value) && value !== false && value !== "";
}

function fallbackProp(...args) {
  return args.find((arg) => arg !== undefined);
}
function omit(obj, fields) {
  const clone = Object.assign({}, obj);
  if (Array.isArray(fields)) {
    fields.forEach((key) => {
      delete clone[key];
    });
  }
  return clone;
}
const useSemanticClassNames = (schema, ...classNames) => {
  return mergeClassNames.apply(void 0, [schema].concat(classNames));
};
const useSemanticStyles = (...styles) => {
  return mergeStyles.apply(void 0, styles);
};
const useSemanticRootStyle = (style, key = "root") => {
  return style
    ? {
        [key]: style,
      }
    : undefined;
};
const useMergeSemantic = (classNamesList, stylesList, info, schema) => {
  const resolvedClassNamesList = classNamesList.map((classNames) =>
    classNames ? resolveStyleOrClass(classNames, info) : undefined,
  );
  const resolvedStylesList = stylesList.map((styles) =>
    styles ? resolveStyleOrClass(styles, info) : undefined,
  );
  const mergedClassNames = useSemanticClassNames.apply(
    void 0,
    [schema].concat(Array.from(resolvedClassNamesList)),
  );
  const mergedStyles = useSemanticStyles.apply(void 0, Array.from(resolvedStylesList));
  return (() => {
    if (!schema) {
      return [mergedClassNames, mergedStyles];
    }
    return [fillObjectBySchema(mergedClassNames, schema), fillObjectBySchema(mergedStyles, schema)];
  })();
};
const fillObjectBySchema = () => {
  throw Error("upload: unexpected nested semantic schema");
};
const getCollapsedHeight = () => ({
  height: 0,
  opacity: 0,
});
const getRealHeight = (node) => ({
  height: node?.scrollHeight ?? 0,
  opacity: node ? 1 : 0,
});
const getCurrentHeight = (node) => ({
  height: node?.offsetHeight ?? 0,
});
const skipOpacityTransition = (_, event) => {
  return event?.deadline === true || (isTransitionEvent(event) && event.propertyName === "height");
};
const initCollapseMotion = (rootCls = defaultPrefixCls) => ({
  motionName: `${rootCls}-motion-collapse`,
  onAppearStart: getCollapsedHeight,
  onEnterStart: getCollapsedHeight,
  onAppearActive: getRealHeight,
  onEnterActive: getRealHeight,
  onLeaveStart: getCurrentHeight,
  onLeaveActive: getCollapsedHeight,
  onAppearEnd: skipOpacityTransition,
  onEnterEnd: skipOpacityTransition,
  onLeaveEnd: skipOpacityTransition,
  motionDeadline: 500,
});
const defaultPrefixCls = "ant";
export function file2Obj(file) {
  return {
    ...file,
    lastModified: file.lastModified,
    lastModifiedDate: file.lastModifiedDate,
    name: file.name,
    size: file.size,
    type: file.type,
    uid: file.uid,
    percent: 0,
    originFileObj: file,
  };
}
export function updateFileList(file, fileList) {
  const nextFileList = Array.from(fileList);
  const fileIndex = nextFileList.findIndex(({ uid }) => uid === file.uid);
  if (fileIndex === -1) {
    nextFileList.push(file);
  } else {
    nextFileList[fileIndex] = file;
  }
  return nextFileList;
}
export function getFileItem(file, fileList) {
  const matchKey = file.uid !== undefined ? "uid" : "name";
  return fileList.filter((item) => item[matchKey] === file[matchKey])[0];
}
export function removeFileItem(file, fileList) {
  const matchKey = file.uid !== undefined ? "uid" : "name";
  const removed = fileList.filter((item) => item[matchKey] !== file[matchKey]);
  if (removed.length === fileList.length) {
    return null;
  }
  return removed;
}
export const isImageUrl = (file) => {
  if (file.type && !file.thumbUrl) {
    return isImageFileType(file.type);
  }
  const url = file.thumbUrl || file.url || "";
  const extension = extname(url || file.name);
  if (/^data:image\//.test(url) || imageExtensions.includes(extension?.toLowerCase() || "")) {
    return true;
  }
  if (/^data:/.test(url)) {
    return false;
  }
  if (extension) {
    return false;
  }
  return true;
};
const extname = (url = "") => {
  const temp = url.split(/#|\?/)[0].split("/");
  const filename = temp[temp.length - 1];
  return (/\.[^./\\]*$/.exec(filename) || [""])[0];
};
const isImageFileType = (type) => type.indexOf("image/") === 0;
const imageExtensions = [
  ".avif",
  ".bmp",
  ".dpg",
  ".gif",
  ".heic",
  ".heif",
  ".ico",
  ".jfif",
  ".jpg",
  ".jpeg",
  ".png",
  ".svg",
  ".tif",
  ".tiff",
  ".webp",
];
const MEASURE_SIZE = 200;
export function nativePreviewImage(file, styleCanvas, host) {
  if (
    typeof styleCanvas !== "function" ||
    !host ||
    ["createCanvas", "createImage", "createReader", "createObjectURL", "revokeObjectURL"].some(
      (key) => typeof host[key] !== "function",
    )
  )
    throw Error("upload: preview platform capabilities required");
  return new Promise((resolve) => {
    if (!file.type || !isImageFileType(file.type)) {
      resolve("");
      return;
    }
    if (file.type.startsWith("image/gif")) {
      const reader = host.createReader();
      reader.onload = () => {
        if (reader.result) {
          resolve(reader.result);
        }
      };
      reader.readAsDataURL(file);
      return;
    }
    const canvas = host.createCanvas();
    canvas.width = MEASURE_SIZE;
    canvas.height = MEASURE_SIZE;
    styleCanvas(
      canvas,
      `position: fixed; left: 0; top: 0; width: ${MEASURE_SIZE}px; height: ${MEASURE_SIZE}px; z-index: 9999; display: none;`,
    );
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const img = host.createImage();
    img.onload = () => {
      const { width, height } = img;
      let drawWidth = MEASURE_SIZE;
      let drawHeight = MEASURE_SIZE;
      let offsetX = 0;
      let offsetY = 0;
      if (width > height) {
        drawHeight = height * (MEASURE_SIZE / width);
        offsetY = -(drawHeight - drawWidth) / 2;
      } else {
        drawWidth = width * (MEASURE_SIZE / height);
        offsetX = -(drawWidth - drawHeight) / 2;
      }
      ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
      const dataURL = canvas.toDataURL();
      document.body.removeChild(canvas);
      host.revokeObjectURL(img.src);
      resolve(dataURL);
    };
    img.crossOrigin = "anonymous";
    img.onerror = () => {
      document.body.removeChild(canvas);
      host.revokeObjectURL(img.src);
      resolve("");
    };
    if (file.type.startsWith("image/svg+xml")) {
      const reader = host.createReader();
      reader.onload = () => {
        if (reader.result && typeof reader.result === "string") {
          img.src = reader.result;
        }
      };
      reader.readAsDataURL(file);
    } else {
      img.src = host.createObjectURL(file);
    }
  });
}
const previewImage = nativePreviewImage;
export function nativePreviewThumbnails(listType, items, previewFile, onUpdate, onError) {
  const forceUpdate = onUpdate,
    observeThumbnail = (promise, file) => {
      if (onError) promise?.catch((error) => onError(error, file));
    };
  const effect = () => {
    if (!listType.startsWith("picture")) {
      return;
    }
    (items || []).forEach((file) => {
      if (
        !(file.originFileObj instanceof File || file.originFileObj instanceof Blob) ||
        file.thumbUrl !== undefined
      ) {
        return;
      }
      file.thumbUrl = "";
      observeThumbnail(
        previewFile?.(file.originFileObj, file).then((previewDataUrl) => {
          file.thumbUrl = previewDataUrl || "";
          forceUpdate();
        }),
        file,
      );
    });
  };
  effect();
}
export function nativeActionClick(customIcon, event, callback) {
  const run = (e) => {
    callback();
    if (viewOps.isValidElement(customIcon)) {
      customIcon.props.onClick?.(e);
    }
  };
  return run(event);
}
export const LIST_IGNORE = `__LIST_IGNORE_${Date.now()}__`;
const FileOutlined = "FileOutlined";
const LoadingOutlined = "LoadingOutlined";
const PaperClipOutlined = "PaperClipOutlined";
const PictureOutlined = "PictureOutlined";
const DeleteOutlined = "DeleteOutlined";
const DownloadOutlined = "DownloadOutlined";
const EyeOutlined = "EyeOutlined";
export const DEFAULT_LOCALE = {
  uploading: "Uploading...",
  removeFile: "Remove file",
  uploadError: "Upload error",
  previewFile: "Preview file",
  downloadFile: "Download file",
};
const defaultLocale = { Upload: DEFAULT_LOCALE };
function getError(option, xhr) {
  const msg = `cannot ${option.method} ${option.action} ${xhr.status}'`;
  const err = new Error(msg);
  err.status = xhr.status;
  err.method = option.method;
  err.url = option.action;
  return err;
}
function getBody(xhr) {
  const text = xhr.responseText || xhr.response;
  if (!text) {
    return text;
  }
  try {
    return JSON.parse(text);
  } catch (_e) {
    return text;
  }
}
export function nativeRequest(option) {
  const xhr = new XMLHttpRequest();
  if (option.onProgress && xhr.upload) {
    xhr.upload.onprogress = function progress(e) {
      if (e.total > 0) {
        e.percent = (e.loaded / e.total) * 100;
      }
      option.onProgress(e);
    };
  }
  const formData = new FormData();
  if (option.data) {
    Object.keys(option.data).forEach((key) => {
      const value = option.data[key];
      if (Array.isArray(value)) {
        value.forEach((item) => {
          formData.append(`${key}[]`, item);
        });
        return;
      }
      formData.append(key, value);
    });
  }
  if (option.file instanceof Blob) {
    formData.append(option.filename, option.file, option.file.name);
  } else {
    formData.append(option.filename, option.file);
  }
  xhr.onerror = function error(e) {
    option.onError(e);
  };
  xhr.onload = function onload() {
    if (xhr.status < 200 || xhr.status >= 300) {
      return option.onError(getError(option, xhr), getBody(xhr));
    }
    return option.onSuccess(getBody(xhr), xhr);
  };
  xhr.open(option.method, option.action, true);
  if (option.withCredentials && "withCredentials" in xhr) {
    xhr.withCredentials = true;
  }
  const headers = option.headers || {};
  if (headers["X-Requested-With"] !== null) {
    xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
  }
  Object.keys(headers).forEach((h) => {
    if (headers[h] !== null) {
      xhr.setRequestHeader(h, headers[h]);
    }
  });
  xhr.send(formData);
  return {
    abort() {
      xhr.abort();
    },
  };
}
const now = Date.now();
let index = 0;
export function nativeUid() {
  return `rc-upload-${now}-${++index}`;
}
const traverseFileTree = async (files, isAccepted) => {
  const flattenFileList = [];
  const progressFileList = [];
  for (const file of files) progressFileList.push(file.webkitGetAsEntry());
  async function readDirectory(directory) {
    const dirReader = directory.createReader();
    const entries = [];
    while (true) {
      const results = await new Promise((resolve) => {
        dirReader.readEntries(resolve, () => resolve([]));
      });
      const n = results.length;
      if (!n) {
        break;
      }
      for (let i = 0; i < n; i++) {
        entries.push(results[i]);
      }
    }
    return entries;
  }
  async function readFile(item) {
    return new Promise((reslove) => {
      item.file((file) => {
        if (isAccepted(file)) {
          if (item.fullPath && !file.webkitRelativePath) {
            Object.defineProperties(file, {
              webkitRelativePath: {
                writable: true,
              },
            });
            file.webkitRelativePath = item.fullPath.replace(/^\//, "");
            Object.defineProperties(file, {
              webkitRelativePath: {
                writable: false,
              },
            });
          }
          reslove(file);
        } else {
          reslove(null);
        }
      });
    });
  }
  const _traverseFileTree = async (item, path) => {
    if (!item) {
      return;
    }
    item.path = path || "";
    if (item.isFile) {
      const file = await readFile(item);
      if (file) {
        flattenFileList.push(file);
      }
    } else if (item.isDirectory) {
      const entries = await readDirectory(item);
      progressFileList.push(...entries);
    }
  };
  let wipIndex = 0;
  while (wipIndex < progressFileList.length) {
    await _traverseFileTree(progressFileList[wipIndex]);
    wipIndex++;
  }
  return flattenFileList;
};
export function nativeAccept(file, acceptedFiles, onWarning) {
  const warning = (valid, message) => {
    if (!valid) onWarning?.(message);
  };
  const accept = (file, acceptedFiles) => {
    if (file && acceptedFiles) {
      const acceptedFilesArray = Array.isArray(acceptedFiles)
        ? acceptedFiles
        : acceptedFiles.split(",");
      const fileName = file.name || "";
      const mimeType = file.type || "";
      const baseMimeType = mimeType.replace(/\/.*$/, "");
      return acceptedFilesArray.some((type) => {
        const validType = type.trim();
        if (/^\*(\/\*)?$/.test(type)) {
          return true;
        }
        if (validType.charAt(0) === ".") {
          const lowerFileName = fileName.toLowerCase();
          const lowerType = validType.toLowerCase();
          let affixList = [lowerType];
          if (lowerType === ".jpg" || lowerType === ".jpeg") {
            affixList = [".jpg", ".jpeg"];
          }
          return affixList.some((affix) => lowerFileName.endsWith(affix));
        }
        if (/\/\*$/.test(validType)) {
          return baseMimeType === validType.replace(/\/.*$/, "");
        }
        if (mimeType === validType) {
          return true;
        }
        if (/^\w+$/.test(validType)) {
          warning(false, `Upload takes an invalidate 'accept' type '${validType}'.Skip for check.`);
          return true;
        }
        return false;
      });
    }
    return true;
  };
  return accept(file, acceptedFiles);
}
function empty() {}
const RC_DEFAULTS = {
  component: "span",
  prefixCls: "rc-upload",
  data: {},
  headers: {},
  name: "file",
  multipart: false,
  onStart: empty,
  onError: empty,
  onSuccess: empty,
  multiple: false,
  beforeUpload: null,
  customRequest: null,
  withCredentials: false,
  openFileDialogOnClick: true,
  hasControlInside: false,
};
export function nativeRcProps(props = {}) {
  const result = { ...props };
  for (const [key, value] of Object.entries(RC_DEFAULTS))
    if (result[key] === undefined) result[key] = value;
  return result;
}
export function nativeFilterFile(props, file, force = false, onWarning) {
  const owner = { props },
    attrAccept = (current, accepted) => nativeAccept(current, accepted, onWarning);
  const run = (file, force = false) => {
    const { accept, directory } = owner.props;
    let filterFn;
    let acceptFormat;
    if (typeof accept === "string") {
      acceptFormat = accept;
    } else {
      const { filter, format } = accept || {};
      acceptFormat = format;
      if (filter === "native") {
        filterFn = () => true;
      } else {
        filterFn = filter;
      }
    }
    const mergedFilter =
      filterFn ||
      (directory || force ? (currentFile) => attrAccept(currentFile, acceptFormat) : () => true);
    return mergedFilter(file);
  };
  return run(file, force);
}
export function nativeSelectFiles(props, files) {
  let selected = [],
    reset = false;
  const owner = {
    props,
    filterFile: (file) => nativeFilterFile(props, file),
    uploadFiles: (files) => {
      selected = files;
    },
    reset: () => {
      reset = true;
    },
  };
  const run = (e) => {
    const { files } = e.target;
    const acceptedFiles = [...files].filter((file) => owner.filterFile(file));
    owner.uploadFiles(acceptedFiles);
    owner.reset();
  };
  run({ target: { files } });
  return { files: selected, reset };
}
export async function nativeTransferFiles(props, dataTransfer, existFileCallback) {
  let selected = [];
  const owner = {
    props,
    filterFile: (file, force) => nativeFilterFile(props, file, force),
    uploadFiles: (files) => {
      selected = files;
    },
  };
  const run = async (dataTransfer, existFileCallback) => {
    const { multiple, directory } = owner.props;
    const items = [...(dataTransfer.items || [])];
    let files = [...(dataTransfer.files || [])];
    if (files.length > 0 || items.some((item) => item.kind === "file")) {
      existFileCallback?.();
    }
    if (directory) {
      files = await traverseFileTree(Array.prototype.slice.call(items), owner.filterFile);
      owner.uploadFiles(files);
    } else {
      let acceptFiles = [...files].filter((file) => owner.filterFile(file, true));
      if (multiple === false) {
        acceptFiles = files.slice(0, 1);
      }
      owner.uploadFiles(acceptFiles);
    }
  };
  await run(dataTransfer, existFileCallback);
  return selected;
}
export async function nativePaste(props, event) {
  let selected = [];
  const owner = {
    props,
    onDataTransferFiles: async (dataTransfer, existFileCallback) => {
      selected = await nativeTransferFiles(props, dataTransfer, existFileCallback);
    },
  };
  const run = async (e) => {
    const { pastable } = owner.props;
    if (!pastable) {
      return;
    }
    if (e.type === "paste") {
      const clipboardData = e.clipboardData;
      return owner.onDataTransferFiles(clipboardData, () => {
        e.preventDefault();
      });
    }
  };
  await run(event);
  return selected;
}
export async function nativeProcessFile(props, file, fileList) {
  const owner = { props };
  const run = async (file, fileList) => {
    const { beforeUpload } = owner.props;
    let transformedFile = file;
    if (beforeUpload) {
      try {
        transformedFile = await beforeUpload(file, fileList);
      } catch (_e) {
        transformedFile = false;
      }
      if (transformedFile === false) {
        return {
          origin: file,
          parsedFile: null,
          action: null,
          data: null,
        };
      }
    }
    const { action } = owner.props;
    let mergedAction;
    if (typeof action === "function") {
      mergedAction = await action(file);
    } else {
      mergedAction = action;
    }
    const { data } = owner.props;
    let mergedData;
    if (typeof data === "function") {
      mergedData = await data(file);
    } else {
      mergedData = data;
    }
    const parsedData =
      (typeof transformedFile === "object" || typeof transformedFile === "string") &&
      transformedFile
        ? transformedFile
        : file;
    let parsedFile;
    if (parsedData instanceof File) {
      parsedFile = parsedData;
    } else {
      parsedFile = new File([parsedData], file.name, {
        type: file.type,
      });
    }
    const mergedParsedFile = parsedFile;
    mergedParsedFile.uid = file.uid;
    return {
      origin: file,
      data: mergedData,
      parsedFile: mergedParsedFile,
      action: mergedAction,
    };
  };
  return run(file, fileList);
}
export function nativeProcessFiles(props, files) {
  const results = [];
  let ordinal = 0;
  const getUid = nativeUid,
    owner = {
      props: { ...props, onBatchStart: () => {} },
      processFile: (file, fileList) => {
        const index = ordinal++;
        return nativeProcessFile(owner.props, file, fileList).then((result) => {
          results[index] = result;
          return result;
        });
      },
      post: () => {},
    };
  const run = (files) => {
    const originFiles = [...files];
    const postFiles = originFiles.map((file) => {
      file.uid = getUid();
      return owner.processFile(file, originFiles);
    });
    return Promise.all(postFiles).then((fileList) => {
      const { onBatchStart } = owner.props;
      onBatchStart?.(
        fileList.map(({ origin, parsedFile }) => ({
          file: origin,
          parsedFile,
        })),
      );
      fileList
        .filter((file) => file.parsedFile !== null)
        .forEach((file) => {
          owner.post(file);
        });
    });
  };
  return run(files).then(() => results);
}
export function nativePost(props, processed, reqs, mounted = true) {
  const owner = { props: nativeRcProps(props), reqs, _isMounted: mounted },
    defaultRequest = nativeRequest;
  const run = ({ data, origin, action, parsedFile }) => {
    if (!owner._isMounted) {
      return;
    }
    const { onStart, customRequest, name, headers, withCredentials, method } = owner.props;
    const { uid } = origin;
    const request = customRequest || defaultRequest;
    const requestOption = {
      action,
      filename: name,
      data,
      file: parsedFile,
      headers,
      withCredentials,
      method: method || "post",
      onProgress: (e) => {
        const { onProgress } = owner.props;
        onProgress?.(e, parsedFile);
      },
      onSuccess: (ret, xhr) => {
        const { onSuccess } = owner.props;
        onSuccess?.(ret, parsedFile, xhr);
        delete owner.reqs[uid];
      },
      onError: (err, ret) => {
        const { onError } = owner.props;
        onError?.(err, ret, parsedFile);
        delete owner.reqs[uid];
      },
    };
    onStart(origin);
    owner.reqs[uid] = request(requestOption, {
      defaultRequest,
    });
  };
  run(processed);
}
export function nativeAbort(reqs, uid) {
  const owner = { reqs };
  const run = (file) => {
    const { reqs } = owner;
    if (file) {
      const uid = file.uid ? file.uid : file;
      if (reqs[uid]?.abort) {
        reqs[uid].abort();
      }
      delete reqs[uid];
    } else {
      Object.keys(reqs).forEach((uid) => {
        if (reqs[uid]?.abort) {
          reqs[uid].abort();
        }
        delete reqs[uid];
      });
    }
  };
  run(uid);
}
export async function nativeBeforeUpload(file, fileList, beforeUpload) {
  const props = { beforeUpload };
  const run = async (file, fileListArgs) => {
    const { beforeUpload } = props;
    let parsedFile = file;
    if (beforeUpload) {
      const result = await beforeUpload(file, fileListArgs);
      if (result === false) {
        return false;
      }
      delete file[LIST_IGNORE];
      if (result === LIST_IGNORE) {
        Object.defineProperty(file, LIST_IGNORE, {
          value: true,
          configurable: true,
        });
        return false;
      }
      if (isPlainObject(result)) {
        parsedFile = result;
      }
    }
    return parsedFile;
  };
  return run(file, fileList);
}
function snapshotFile(file) {
  if (file === null || typeof file !== "object") return file;
  const prototype = Object.getPrototypeOf(file);
  return prototype === Object.prototype || prototype === null ? { ...file } : file;
}
export function nativeChange(file, changedFileList, maxCount, event) {
  let fileList = changedFileList;
  const changes = [],
    effects = [];
  const setMergedFileList = (next) => {
      fileList = next;
    },
    onChange = (info) => {
      const snapshot = {
        ...info,
        file: snapshotFile(info.file),
        fileList: info.fileList.map(snapshotFile),
      };
      changes.push(snapshot);
      effects.push({ type: "change", info: snapshot });
    };
  const run = (file, changedFileList, event) => {
    let cloneList = Array.from(changedFileList);
    let exceedMaxCount = false;
    if (maxCount === 1) {
      cloneList = cloneList.slice(-1);
    } else if (maxCount) {
      exceedMaxCount = cloneList.length > maxCount;
      cloneList = cloneList.slice(0, maxCount);
    }
    flushSync(() => {
      setMergedFileList(cloneList);
    });
    const changeInfo = {
      file: file,
      fileList: cloneList,
    };
    if (event) {
      changeInfo.event = event;
    }
    if (!exceedMaxCount || file.status === "removed" || cloneList.some((f) => f.uid === file.uid)) {
      flushSync(() => {
        onChange?.(changeInfo);
      });
    }
  };
  run(file, changedFileList, event);
  return { fileList, changes, effects };
}
function collector(current, maxCount) {
  const result = { fileList: current, changes: [], effects: [] };
  return {
    result,
    change: (file, list, event) => {
      const next = nativeChange(file, list, maxCount, event);
      result.fileList = next.fileList;
      result.changes.push(...next.changes);
      result.effects.push(...next.effects);
    },
  };
}
export function nativeBatch(current, batchFileInfoList, maxCount) {
  const mergedFileList = current,
    record = collector(current, maxCount),
    onInternalChange = record.change;
  const run = (batchFileInfoList) => {
    const filteredFileInfoList = batchFileInfoList.filter((info) => !info.file[LIST_IGNORE]);
    if (!filteredFileInfoList.length) {
      return;
    }
    const objectFileList = filteredFileInfoList.map((info) => file2Obj(info.file));
    let newFileList = Array.from(mergedFileList);
    objectFileList.forEach((fileObj) => {
      newFileList = updateFileList(fileObj, newFileList);
    });
    objectFileList.forEach((fileObj, index) => {
      let triggerFileObj = fileObj;
      if (!filteredFileInfoList[index].parsedFile) {
        const { originFileObj } = fileObj;
        let clone;
        try {
          clone = new File([originFileObj], originFileObj.name, {
            lastModified: originFileObj.lastModified,
            type: originFileObj.type,
          });
        } catch {
          clone = new Blob([originFileObj], {
            type: originFileObj.type,
          });
          clone.name = originFileObj.name;
          clone.lastModified = originFileObj.lastModified ?? Date.now();
          clone.lastModifiedDate = originFileObj.lastModifiedDate ?? new Date(clone.lastModified);
        }
        if (originFileObj.webkitRelativePath) {
          Object.defineProperty(clone, "webkitRelativePath", {
            value: originFileObj.webkitRelativePath,
          });
        }
        clone.uid = fileObj.uid;
        triggerFileObj = clone;
      } else {
        fileObj.status = "uploading";
      }
      onInternalChange(triggerFileObj, newFileList);
    });
  };
  run(batchFileInfoList);
  return record.result;
}
export function nativeSuccess(current, response, file, xhr, maxCount) {
  const mergedFileList = current,
    record = collector(current, maxCount),
    onInternalChange = record.change;
  const run = (response, file, xhr) => {
    try {
      if (typeof response === "string") {
        response = JSON.parse(response);
      }
    } catch {}
    if (!getFileItem(file, mergedFileList)) {
      return;
    }
    const targetItem = file2Obj(file);
    targetItem.status = "done";
    targetItem.percent = 100;
    targetItem.response = response;
    targetItem.xhr = xhr;
    const nextFileList = updateFileList(targetItem, mergedFileList);
    onInternalChange(targetItem, nextFileList);
  };
  run(response, file, xhr);
  return record.result;
}
export function nativeProgress(current, event, file, maxCount) {
  const mergedFileList = current,
    record = collector(current, maxCount),
    onInternalChange = record.change;
  const run = (e, file) => {
    if (!getFileItem(file, mergedFileList)) {
      return;
    }
    const targetItem = file2Obj(file);
    targetItem.status = "uploading";
    targetItem.percent = e.percent;
    const nextFileList = updateFileList(targetItem, mergedFileList);
    onInternalChange(targetItem, nextFileList, e);
  };
  run(event, file);
  return record.result;
}
export function nativeError(current, error, response, file, maxCount) {
  const mergedFileList = current,
    record = collector(current, maxCount),
    onInternalChange = record.change;
  const run = (error, response, file) => {
    if (!getFileItem(file, mergedFileList)) {
      return;
    }
    const targetItem = file2Obj(file);
    targetItem.error = error;
    targetItem.response = response;
    targetItem.status = "error";
    const nextFileList = updateFileList(targetItem, mergedFileList);
    onInternalChange(targetItem, nextFileList);
  };
  run(error, response, file);
  return record.result;
}
export function nativeRemove(current, file, resolved, maxCount) {
  const record = collector(current, maxCount),
    onInternalChange = record.change,
    getMergedFileList = () => current;
  let currentFile;
  const uploadRef = {
    current: { abort: (file) => record.result.effects.push({ type: "abort", file }) },
  };
  const run = (ret) => {
    if (ret === false) {
      return;
    }
    const currentFileList = getMergedFileList();
    const removedFileList = removeFileItem(file, currentFileList);
    if (removedFileList) {
      currentFile = {
        ...file,
        status: "removed",
      };
      currentFileList.forEach((item) => {
        const matchKey = currentFile.uid !== undefined ? "uid" : "name";
        if (item[matchKey] === currentFile[matchKey] && !Object.isFrozen(item)) {
          item.status = "removed";
        }
      });
      uploadRef.current?.abort(currentFile);
      onInternalChange(currentFile, removedFileList);
    }
  };
  run(resolved);
  return record.result;
}
function stableMotionChild(element) {
  const props = element.props;
  const {
    visible = true,
    removeOnLeave = true,
    forceRender,
    children,

    leavedClassName,
    eventProps,
  } = props;
  const mergedProps = { ...eventProps, visible },
    mergedVisible = visible,
    renderedRef = { current: visible },
    nodeRef = { current: null };
  let motionChildren;
  if (mergedVisible) {
    motionChildren = children(
      {
        ...mergedProps,
      },
      nodeRef,
    );
  } else if (!removeOnLeave && renderedRef.current && leavedClassName) {
    motionChildren = children(
      {
        ...mergedProps,
        className: leavedClassName,
      },
      nodeRef,
    );
  } else if (forceRender || (!removeOnLeave && !leavedClassName)) {
    motionChildren = children(
      {
        ...mergedProps,
        style: {
          display: "none",
        },
      },
      nodeRef,
    );
  } else {
    motionChildren = null;
  }
  return motionChildren;
}
function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (!isNode(value)) return value;
  const props =
    value.type === CSSMotion && typeof value.props.children === "function"
      ? { ...value.props, children: value.props.children({ className: "", style: undefined }) }
      : value.props;
  return { ...value, props: cleanProps(props) };
}
function cleanProps(props) {
  return Object.fromEntries(
    Object.entries(props)
      .filter(
        ([key, value]) =>
          typeof value !== "function" &&
          key !== "ref" &&
          key !== "key" &&
          !/^on[A-Z]/.test(key) &&
          ![
            "beforeUpload",
            "customRequest",
            "previewFile",
            "iconRender",
            "itemRender",
            "isImageUrl",
            "actionIconRender",
            "getPopupContainer",
          ].includes(key),
      )
      .map(([key, value]) => [
        key,
        key === "showUploadList" && value && typeof value === "object"
          ? cleanProps(value)
          : clean(value),
      ]),
  );
}
function flatten(element) {
  const props = cleanProps(element.props);
  delete props.children;
  return { tag: element.type, ...props, styleOrder: Object.keys(props.style ?? {}) };
}
function children(element) {
  return Array.isArray(element.props.children) ? element.props.children : [element.props.children];
}
function findNodes(element, type, result = []) {
  if (Array.isArray(element)) {
    for (const child of element) findNodes(child, type, result);
  } else if (isNode(element)) {
    if (element.type === type) result.push(element);
    findNodes(element.props.children, type, result);
    if (element.type === UploadList) findNodes(element.props.appendAction, type, result);
  }
  return result;
}
export function nativePrepare(input = {}, context = {}) {
  const getPrefixCls = (name, custom) =>
    custom || (name ? (context.prefixCls ?? "ant-upload") : (context.rootPrefixCls ?? "ant"));
  const ConfigContext = {},
    DisabledContext = {};
  let itemFile,
    preparingPrototype = false;
  const roleNames = ["extra", "icon", "previewIcon", "removeIcon", "downloadIcon", "item"],
    roles = input.contentRoles ?? [];
  if (
    !Array.isArray(roles) ||
    roles.some((role) => !roleNames.includes(role)) ||
    new Set(roles).size !== roles.length
  )
    throw Error("upload: invalid content roles");
  const renderCalls = [],
    pendingContents = [],
    pendingKeys = new Set();
  const content = (file, role) => {
    if (typeof file.uid !== "string") throw Error("upload: content requires file uid");
    const uid = file.uid;
    renderCalls.push({ uid, role });
    const values =
      context.contents && Object.hasOwn(context.contents, uid) ? context.contents[uid] : undefined;
    if (!values || !Object.hasOwn(values, role)) {
      const key = JSON.stringify([uid, role]);
      if (!pendingKeys.has(key)) {
        pendingKeys.add(key);
        pendingContents.push({ uid, role });
      }
      return node("AntgoUploadPending", { uid, role });
    }
    const value = values[role];
    if (
      value === undefined ||
      value === null ||
      ["boolean", "string", "number"].includes(typeof value)
    )
      return value;
    if (
      isNode(value) &&
      value.type === "AntgoUploadContent" &&
      typeof value.props?.source === "string" &&
      value.props.role === role
    )
      return node(value.type, value.props);
    throw Error("upload: invalid prepared content result");
  };
  const preparedInput = { ...input },
    listInput =
      input.showUploadList && typeof input.showUploadList === "object"
        ? { ...input.showUploadList }
        : {};
  if (input.isImageUrlResolve !== undefined) {
    validateExpression(input.isImageUrlResolve, false);
    preparedInput.isImageUrl = (file) =>
      evaluateExpression(input.isImageUrlResolve, { value: file });
  }
  for (const role of ["extra", "previewIcon", "removeIcon", "downloadIcon"])
    if (roles.includes(role)) listInput[role] = (file) => content(file, role);
  for (const name of ["showRemoveIcon", "showPreviewIcon", "showDownloadIcon"]) {
    const expression = input[`${name}Resolve`];
    if (expression !== undefined) {
      validateExpression(expression, false);
      listInput[name] = (file) => evaluateExpression(expression, { value: file });
    }
  }
  if (
    input.showUploadList !== false &&
    (roles.some((role) => ["extra", "previewIcon", "removeIcon", "downloadIcon"].includes(role)) ||
      ["showRemoveIconResolve", "showPreviewIconResolve", "showDownloadIconResolve"].some(
        (name) => input[name] !== undefined,
      ))
  )
    preparedInput.showUploadList = listInput;
  if (roles.includes("icon")) preparedInput.iconRender = (file) => content(file, "icon");
  const viewOps = {
    ...globalReact,
    useContext: (target) =>
      target === DisabledContext ? (context.disabled ?? false) : { getPrefixCls },
    useState: (initial) => [
      itemFile && context.itemStatus && Object.hasOwn(context.itemStatus, itemFile.uid)
        ? context.itemStatus[itemFile.uid]
        : initial === "drop"
          ? (context.dragState ?? initial)
          : initial,
      () => {},
    ],
  };
  const useControlledState = (initial, controlled) => [
      Object.hasOwn(context, "fileList")
        ? context.fileList
        : controlled === undefined
          ? initial
          : controlled,
      () => {},
    ],
    useEvent = (callback) => callback;
  const useComponentConfig = () => ({
    getPrefixCls,
    direction: context.direction,
    ...context.component,
  });
  const useStyle = () => [context.hashClass ?? "", context.cssVarClass ?? ""];
  const useLocale = () => [{ ...DEFAULT_LOCALE, ...context.locale }];
  const useForceUpdate = () => [0, () => {}],
    useDelayState = () => [
      typeof context.showProgress === "object"
        ? !!context.showProgress[itemFile.uid]
        : !!context.showProgress,
      () => {},
    ];
  const InternalUpload = (props, ref) => {
    const config = useComponentConfig("upload");
    const {
      fileList,
      defaultFileList,
      onRemove,
      showUploadList = true,
      listType = "text",
      onPreview,
      onDownload,
      onChange,
      onDrop,
      onFocus,
      previewFile,
      disabled: customDisabled,
      locale: propLocale,
      iconRender,
      isImageUrl,
      progress: customProgress,
      prefixCls: customizePrefixCls,
      className,
      type = "select",
      children,
      style,
      itemRender,
      maxCount,
      data = {},
      multiple = false,
      hasControlInside = true,
      action = "",
      accept: customAccept,
      supportServerRender = true,
      rootClassName,
      styles,
      classNames,
    } = props;
    const disabled = viewOps.useContext(DisabledContext);
    const mergedDisabled = customDisabled ?? disabled;
    const customRequest = props.customRequest || config.customRequest;
    const mergedProgress =
      config.progress || customProgress
        ? {
            ...config.progress,
            ...customProgress,
          }
        : undefined;
    const mergedAccept = fallbackProp(customAccept, config.accept, "");
    const [internalFileList, setMergedFileList] = useControlledState(defaultFileList, fileList);
    const mergedFileList = internalFileList || [];
    const getMergedFileList = useEvent(() => mergedFileList);
    const [dragState, setDragState] = viewOps.useState("drop");
    const uploadRef = viewOps.useRef(null);
    const wrapRef = viewOps.useRef(null);
    (() => {
      const timestamp = Date.now();
      (fileList || []).forEach((file, index) => {
        if (!file.uid && !Object.isFrozen(file)) {
          file.uid = `__AUTO__${timestamp}_${index}__`;
        }
      });
    })();
    const onInternalChange = (file, changedFileList, event) => {
      let cloneList = Array.from(changedFileList);
      let exceedMaxCount = false;
      if (maxCount === 1) {
        cloneList = cloneList.slice(-1);
      } else if (maxCount) {
        exceedMaxCount = cloneList.length > maxCount;
        cloneList = cloneList.slice(0, maxCount);
      }
      flushSync(() => {
        setMergedFileList(cloneList);
      });
      const changeInfo = {
        file: file,
        fileList: cloneList,
      };
      if (event) {
        changeInfo.event = event;
      }
      if (
        !exceedMaxCount ||
        file.status === "removed" ||
        cloneList.some((f) => f.uid === file.uid)
      ) {
        flushSync(() => {
          onChange?.(changeInfo);
        });
      }
    };
    const mergedBeforeUpload = async (file, fileListArgs) => {
      const { beforeUpload } = props;
      let parsedFile = file;
      if (beforeUpload) {
        const result = await beforeUpload(file, fileListArgs);
        if (result === false) {
          return false;
        }
        delete file[LIST_IGNORE];
        if (result === LIST_IGNORE) {
          Object.defineProperty(file, LIST_IGNORE, {
            value: true,
            configurable: true,
          });
          return false;
        }
        if (isPlainObject(result)) {
          parsedFile = result;
        }
      }
      return parsedFile;
    };
    const onBatchStart = (batchFileInfoList) => {
      const filteredFileInfoList = batchFileInfoList.filter((info) => !info.file[LIST_IGNORE]);
      if (!filteredFileInfoList.length) {
        return;
      }
      const objectFileList = filteredFileInfoList.map((info) => file2Obj(info.file));
      let newFileList = Array.from(mergedFileList);
      objectFileList.forEach((fileObj) => {
        newFileList = updateFileList(fileObj, newFileList);
      });
      objectFileList.forEach((fileObj, index) => {
        let triggerFileObj = fileObj;
        if (!filteredFileInfoList[index].parsedFile) {
          const { originFileObj } = fileObj;
          let clone;
          try {
            clone = new File([originFileObj], originFileObj.name, {
              lastModified: originFileObj.lastModified,
              type: originFileObj.type,
            });
          } catch {
            clone = new Blob([originFileObj], {
              type: originFileObj.type,
            });
            clone.name = originFileObj.name;
            clone.lastModified = originFileObj.lastModified ?? Date.now();
            clone.lastModifiedDate = originFileObj.lastModifiedDate ?? new Date(clone.lastModified);
          }
          if (originFileObj.webkitRelativePath) {
            Object.defineProperty(clone, "webkitRelativePath", {
              value: originFileObj.webkitRelativePath,
            });
          }
          clone.uid = fileObj.uid;
          triggerFileObj = clone;
        } else {
          fileObj.status = "uploading";
        }
        onInternalChange(triggerFileObj, newFileList);
      });
    };
    const onSuccess = (response, file, xhr) => {
      try {
        if (typeof response === "string") {
          response = JSON.parse(response);
        }
      } catch {}
      if (!getFileItem(file, mergedFileList)) {
        return;
      }
      const targetItem = file2Obj(file);
      targetItem.status = "done";
      targetItem.percent = 100;
      targetItem.response = response;
      targetItem.xhr = xhr;
      const nextFileList = updateFileList(targetItem, mergedFileList);
      onInternalChange(targetItem, nextFileList);
    };
    const onProgress = (e, file) => {
      if (!getFileItem(file, mergedFileList)) {
        return;
      }
      const targetItem = file2Obj(file);
      targetItem.status = "uploading";
      targetItem.percent = e.percent;
      const nextFileList = updateFileList(targetItem, mergedFileList);
      onInternalChange(targetItem, nextFileList, e);
    };
    const onError = (error, response, file) => {
      if (!getFileItem(file, mergedFileList)) {
        return;
      }
      const targetItem = file2Obj(file);
      targetItem.error = error;
      targetItem.response = response;
      targetItem.status = "error";
      const nextFileList = updateFileList(targetItem, mergedFileList);
      onInternalChange(targetItem, nextFileList);
    };
    const handleRemove = (file) => {
      let currentFile;
      Promise.resolve(isFunction(onRemove) ? onRemove(file) : onRemove).then((ret) => {
        if (ret === false) {
          return;
        }
        const currentFileList = getMergedFileList();
        const removedFileList = removeFileItem(file, currentFileList);
        if (removedFileList) {
          currentFile = {
            ...file,
            status: "removed",
          };
          currentFileList.forEach((item) => {
            const matchKey = currentFile.uid !== undefined ? "uid" : "name";
            if (item[matchKey] === currentFile[matchKey] && !Object.isFrozen(item)) {
              item.status = "removed";
            }
          });
          uploadRef.current?.abort(currentFile);
          onInternalChange(currentFile, removedFileList);
        }
      });
    };
    const onFileDrop = (e) => {
      setDragState(e.type);
      if (e.type === "drop") {
        onDrop?.(e);
      }
    };
    viewOps.useImperativeHandle(ref, () => ({
      onBatchStart,
      onSuccess,
      onProgress,
      onError,
      fileList: mergedFileList,
      upload: uploadRef.current,
      nativeElement: wrapRef.current,
    }));
    const {
      getPrefixCls,
      direction,
      className: contextClassName,
      style: contextStyle,
      classNames: contextClassNames,
      styles: contextStyles,
    } = useComponentConfig("upload");
    const prefixCls = getPrefixCls("upload", customizePrefixCls);
    const mergedProps = {
      ...props,
      listType,
      showUploadList,
      type,
      multiple,
      hasControlInside,
      supportServerRender,
      disabled: mergedDisabled,
    };
    const contextTriggerStyle = useSemanticRootStyle(contextStyle, "trigger");
    const triggerStyle = useSemanticRootStyle(style, "trigger");
    const [mergedClassNames, mergedStyles] = useMergeSemantic(
      [contextClassNames, classNames],
      [contextStyles, contextTriggerStyle, styles, triggerStyle],
      {
        props: mergedProps,
      },
    );
    const rcUploadProps = {
      onBatchStart,
      onError,
      onProgress,
      onSuccess,
      ...props,
      customRequest,
      data,
      multiple,
      action,
      accept: mergedAccept,
      supportServerRender,
      prefixCls,
      disabled: mergedDisabled,
      beforeUpload: mergedBeforeUpload,
      onChange: undefined,
      hasControlInside,
    };
    delete rcUploadProps.className;
    delete rcUploadProps.onFocus;
    delete rcUploadProps.style;
    if (!children || mergedDisabled) {
      delete rcUploadProps.id;
    }
    const wrapperCls = `${prefixCls}-wrapper`;
    const [hashId, cssVarCls] = useStyle(prefixCls, wrapperCls);
    const [contextLocale] = useLocale("Upload", defaultLocale.Upload);
    const {
      showRemoveIcon,
      showPreviewIcon,
      showDownloadIcon,
      removeIcon,
      previewIcon,
      downloadIcon,
      extra,
    } = typeof showUploadList === "boolean" ? {} : showUploadList;
    const realShowRemoveIcon =
      typeof showRemoveIcon === "undefined" ? !mergedDisabled : showRemoveIcon;
    const renderUploadList = (button, buttonVisible) => {
      if (!showUploadList) {
        return button;
      }
      return viewOps.createElement(UploadList, {
        classNames: mergedClassNames,
        styles: mergedStyles,
        prefixCls: prefixCls,
        listType: listType,
        items: mergedFileList,
        previewFile: previewFile,
        onPreview: onPreview,
        onDownload: onDownload,
        onRemove: handleRemove,
        showRemoveIcon: realShowRemoveIcon,
        showPreviewIcon: showPreviewIcon,
        showDownloadIcon: showDownloadIcon,
        removeIcon: removeIcon,
        previewIcon: previewIcon,
        downloadIcon: downloadIcon,
        iconRender: iconRender,
        extra: extra,
        locale: {
          ...contextLocale,
          ...propLocale,
        },
        isImageUrl: isImageUrl,
        progress: mergedProgress,
        appendAction: button,
        appendActionVisible: buttonVisible,
        itemRender: itemRender,
        disabled: mergedDisabled,
      });
    };
    const mergedRootCls = joinClasses(
      wrapperCls,
      className,
      rootClassName,
      hashId,
      cssVarCls,
      contextClassName,
      mergedClassNames.root,
      {
        [`${prefixCls}-rtl`]: direction === "rtl",
        [`${prefixCls}-picture-card-wrapper`]: listType === "picture-card",
        [`${prefixCls}-picture-circle-wrapper`]: listType === "picture-circle",
      },
    );
    const mergedRootStyle = {
      ...mergedStyles.root,
    };
    if (type === "drag") {
      const dragCls = joinClasses(
        hashId,
        prefixCls,
        `${prefixCls}-drag`,
        {
          [`${prefixCls}-drag-uploading`]: mergedFileList.some(
            (file) => file.status === "uploading",
          ),
          [`${prefixCls}-drag-hover`]: dragState === "dragover",
          [`${prefixCls}-disabled`]: mergedDisabled,
          [`${prefixCls}-rtl`]: direction === "rtl",
        },
        mergedClassNames.trigger,
      );
      return {
        element: viewOps.createElement(
          "span",
          {
            className: mergedRootCls,
            ref: wrapRef,
            style: mergedRootStyle,
            onFocus: onFocus,
          },
          viewOps.createElement(
            "div",
            {
              className: dragCls,
              style: mergedStyles.trigger,
              onDrop: onFileDrop,
              onDragOver: onFileDrop,
              onDragLeave: onFileDrop,
            },
            viewOps.createElement(
              RcUpload,
              {
                ...rcUploadProps,
                ref: uploadRef,
                className: `${prefixCls}-btn`,
              },
              viewOps.createElement(
                "div",
                {
                  className: `${prefixCls}-drag-container`,
                },
                children,
              ),
            ),
          ),
          renderUploadList(),
        ),
        mergedFileList,
        mergedDisabled,
        mergedProps,
        rcUploadProps,
        prefixCls,
        listPrototype: ((button, buttonVisible) => {
          return viewOps.createElement(UploadList, {
            classNames: mergedClassNames,
            styles: mergedStyles,
            prefixCls: prefixCls,
            listType: listType,
            items: mergedFileList,
            previewFile: previewFile,
            onPreview: onPreview,
            onDownload: onDownload,
            onRemove: handleRemove,
            showRemoveIcon: realShowRemoveIcon,
            showPreviewIcon: showPreviewIcon,
            showDownloadIcon: showDownloadIcon,
            removeIcon: removeIcon,
            previewIcon: previewIcon,
            downloadIcon: downloadIcon,
            iconRender: iconRender,
            extra: extra,
            locale: {
              ...contextLocale,
              ...propLocale,
            },
            isImageUrl: isImageUrl,
            progress: mergedProgress,
            appendAction: button,
            appendActionVisible: buttonVisible,
            itemRender: itemRender,
            disabled: mergedDisabled,
          });
        })(),
      };
    }
    const uploadBtnCls = joinClasses(
      prefixCls,
      `${prefixCls}-select`,
      {
        [`${prefixCls}-disabled`]: mergedDisabled,
        [`${prefixCls}-hidden`]: !children,
      },
      mergedClassNames.trigger,
    );
    const uploadButton = viewOps.createElement(
      "div",
      {
        className: uploadBtnCls,
        style: mergedStyles.trigger,
      },
      viewOps.createElement(RcUpload, {
        ...rcUploadProps,
        ref: uploadRef,
      }),
    );
    if (listType === "picture-card" || listType === "picture-circle") {
      return {
        element: viewOps.createElement(
          "span",
          {
            className: mergedRootCls,
            ref: wrapRef,
            style: mergedRootStyle,
            onFocus: onFocus,
          },
          renderUploadList(uploadButton, !!children),
        ),
        mergedFileList,
        mergedDisabled,
        mergedProps,
        rcUploadProps,
        prefixCls,
        listPrototype: ((button, buttonVisible) => {
          return viewOps.createElement(UploadList, {
            classNames: mergedClassNames,
            styles: mergedStyles,
            prefixCls: prefixCls,
            listType: listType,
            items: mergedFileList,
            previewFile: previewFile,
            onPreview: onPreview,
            onDownload: onDownload,
            onRemove: handleRemove,
            showRemoveIcon: realShowRemoveIcon,
            showPreviewIcon: showPreviewIcon,
            showDownloadIcon: showDownloadIcon,
            removeIcon: removeIcon,
            previewIcon: previewIcon,
            downloadIcon: downloadIcon,
            iconRender: iconRender,
            extra: extra,
            locale: {
              ...contextLocale,
              ...propLocale,
            },
            isImageUrl: isImageUrl,
            progress: mergedProgress,
            appendAction: button,
            appendActionVisible: buttonVisible,
            itemRender: itemRender,
            disabled: mergedDisabled,
          });
        })(),
      };
    }
    return {
      element: viewOps.createElement(
        "span",
        {
          className: mergedRootCls,
          ref: wrapRef,
          style: mergedRootStyle,
          onFocus: onFocus,
        },
        uploadButton,
        renderUploadList(),
      ),
      mergedFileList,
      mergedDisabled,
      mergedProps,
      rcUploadProps,
      prefixCls,
      listPrototype: ((button, buttonVisible) => {
        return viewOps.createElement(UploadList, {
          classNames: mergedClassNames,
          styles: mergedStyles,
          prefixCls: prefixCls,
          listType: listType,
          items: mergedFileList,
          previewFile: previewFile,
          onPreview: onPreview,
          onDownload: onDownload,
          onRemove: handleRemove,
          showRemoveIcon: realShowRemoveIcon,
          showPreviewIcon: showPreviewIcon,
          showDownloadIcon: showDownloadIcon,
          removeIcon: removeIcon,
          previewIcon: previewIcon,
          downloadIcon: downloadIcon,
          iconRender: iconRender,
          extra: extra,
          locale: {
            ...contextLocale,
            ...propLocale,
          },
          isImageUrl: isImageUrl,
          progress: mergedProgress,
          appendAction: button,
          appendActionVisible: buttonVisible,
          itemRender: itemRender,
          disabled: mergedDisabled,
        });
      })(),
    };
  };
  const Dragger = (props, ref) => {
    const { style, height, hasControlInside = false, children, ...restProps } = props;
    const mergedStyle = {
      ...style,
      ...(isNonNullable(height) && {
        height,
      }),
    };
    return viewOps.createElement(
      Upload,
      {
        ref: ref,
        hasControlInside: hasControlInside,
        ...restProps,
        style: mergedStyle,
        type: "drag",
      },
      children,
    );
  };
  const InternalUploadList = (props, ref) => {
    const {
      listType = "text",
      previewFile = previewImage,
      onPreview,
      onDownload,
      onRemove,
      locale,
      iconRender,
      isImageUrl: isImgUrl = isImageUrl,
      prefixCls: customizePrefixCls,
      items = [],
      showPreviewIcon = true,
      showRemoveIcon = true,
      showDownloadIcon = false,
      removeIcon,
      previewIcon,
      downloadIcon,
      extra,
      progress = {
        size: [-1, 2],
        showInfo: false,
      },
      appendAction,
      appendActionVisible = true,
      itemRender,
      disabled,
      classNames: uploadListClassNames,
      styles,
    } = props;
    const [, forceUpdate] = useForceUpdate();
    const [motionAppear, setMotionAppear] = viewOps.useState(false);
    const isPictureCardOrCirle = ["picture-card", "picture-circle"].includes(listType);
    viewOps.useEffect(() => {
      if (!listType.startsWith("picture")) {
        return;
      }
      (items || []).forEach((file) => {
        if (
          !(file.originFileObj instanceof File || file.originFileObj instanceof Blob) ||
          file.thumbUrl !== undefined
        ) {
          return;
        }
        file.thumbUrl = "";
        previewFile?.(file.originFileObj).then((previewDataUrl) => {
          file.thumbUrl = previewDataUrl || "";
          forceUpdate();
        });
      });
    }, [listType, items, previewFile]);
    viewOps.useEffect(() => {
      setMotionAppear(true);
    }, []);
    const onInternalPreview = (file, e) => {
      if (!onPreview) {
        return;
      }
      e?.preventDefault();
      return onPreview(file);
    };
    const onInternalDownload = (file) => {
      if (isFunction(onDownload)) {
        onDownload(file);
      } else if (file.url) {
        window.open(file.url, "_blank", "noopener");
      }
    };
    const onInternalClose = (file) => {
      onRemove?.(file);
    };
    const internalIconRender = (file) => {
      if (iconRender) {
        return iconRender(file, listType);
      }
      const isLoading = file.status === "uploading";
      if (listType.startsWith("picture")) {
        const loadingIcon =
          listType === "picture" ? viewOps.createElement(LoadingOutlined, null) : locale.uploading;
        const fileIcon = isImgUrl?.(file)
          ? viewOps.createElement(PictureOutlined, null)
          : viewOps.createElement(FileOutlined, null);
        return isLoading ? loadingIcon : fileIcon;
      }
      return isLoading
        ? viewOps.createElement(LoadingOutlined, null)
        : viewOps.createElement(PaperClipOutlined, null);
    };
    const actionIconRender = (customIcon, callback, prefixCls, title, acceptUploadDisabled) => {
      const btnProps = {
        type: "text",
        size: "small",
        title,
        "aria-label": title || undefined,
        onClick: (e) => {
          callback();
          if (viewOps.isValidElement(customIcon)) {
            customIcon.props.onClick?.(e);
          }
        },
        className: `${prefixCls}-list-item-action`,
        disabled: acceptUploadDisabled ? disabled : false,
      };
      return viewOps.isValidElement(customIcon)
        ? viewOps.createElement(Button, {
            ...btnProps,
            icon: cloneElement(customIcon, {
              ...customIcon.props,
              onClick: () => {},
            }),
          })
        : viewOps.createElement(
            Button,
            {
              ...btnProps,
            },
            viewOps.createElement("span", null, customIcon),
          );
    };
    viewOps.useImperativeHandle(ref, () => ({
      handlePreview: onInternalPreview,
      handleDownload: onInternalDownload,
    }));
    const { getPrefixCls } = viewOps.useContext(ConfigContext);
    const prefixCls = getPrefixCls("upload", customizePrefixCls);
    const rootPrefixCls = getPrefixCls();
    const listClassNames = joinClasses(
      `${prefixCls}-list`,
      `${prefixCls}-list-${listType}`,
      uploadListClassNames?.list,
    );
    const listItemMotion = omit(initCollapseMotion(rootPrefixCls), [
      "onAppearEnd",
      "onEnterEnd",
      "onLeaveEnd",
    ]);
    const motionConfig = {
      ...(isPictureCardOrCirle ? {} : listItemMotion),
      motionDeadline: 2000,
      motionName: `${prefixCls}-${isPictureCardOrCirle ? "animate-inline" : "animate"}`,
      keys: Array.from(
        items.map((file) => ({
          key: file.uid,
          file,
        })),
      ),
      motionAppear,
    };
    return viewOps.createElement(
      "div",
      {
        className: listClassNames,
        style: styles?.list,
      },
      viewOps.createElement(
        CSSMotionList,
        {
          ...motionConfig,
          component: false,
        },
        ({ key, file, className: motionClassName, style: motionStyle }) =>
          viewOps.createElement(ListItem, {
            key: key,
            locale: locale,
            prefixCls: prefixCls,
            className: motionClassName,
            style: motionStyle,
            classNames: uploadListClassNames,
            styles: styles,
            file: file,
            items: items,
            progress: progress,
            listType: listType,
            isImgUrl: isImgUrl,
            showPreviewIcon: showPreviewIcon,
            showRemoveIcon: showRemoveIcon,
            showDownloadIcon: showDownloadIcon,
            removeIcon: removeIcon,
            previewIcon: previewIcon,
            downloadIcon: downloadIcon,
            extra: extra,
            iconRender: internalIconRender,
            actionIconRender: actionIconRender,
            itemRender: itemRender,
            onPreview: onInternalPreview,
            hasPreview: !!onPreview,
            onDownload: onInternalDownload,
            onClose: onInternalClose,
          }),
      ),
      appendAction &&
        viewOps.createElement(
          CSSMotion,
          {
            ...motionConfig,
            visible: appendActionVisible,
            forceRender: true,
          },
          ({ className: motionClassName, style: motionStyle }) =>
            cloneElement(appendAction, (oriProps) => ({
              className: joinClasses(oriProps.className, motionClassName),
              style: {
                ...motionStyle,
                pointerEvents: motionClassName ? "none" : undefined,
                ...oriProps.style,
              },
            })),
        ),
    );
  };
  const Item = (
    {
      prefixCls,
      className,
      style,
      classNames: itemClassNames,
      styles,
      locale,
      listType,
      file,
      items,
      progress: progressProps,
      iconRender,
      actionIconRender,
      itemRender,
      isImgUrl,
      showPreviewIcon,
      showRemoveIcon,
      showDownloadIcon,
      previewIcon: customPreviewIcon,
      removeIcon: customRemoveIcon,
      downloadIcon: customDownloadIcon,
      extra: customExtra,
      onPreview,
      hasPreview,
      onDownload,
      onClose,
    },
    ref,
  ) => {
    const { status } = file;
    const [mergedStatus, setMergedStatus] = viewOps.useState(status);
    viewOps.useEffect(() => {
      if (status !== "removed") {
        setMergedStatus(status);
      }
    }, [status]);
    const [showProgress, setShowProgress] = useDelayState(false);
    viewOps.useEffect(() => {
      setShowProgress(true, {
        ms: 300,
      });
    }, []);
    const iconNode = iconRender(file);
    let icon = viewOps.createElement(
      "div",
      {
        className: `${prefixCls}-icon`,
      },
      iconNode,
    );
    if (listType === "picture" || listType === "picture-card" || listType === "picture-circle") {
      if (mergedStatus === "uploading" || (!file.thumbUrl && !file.url)) {
        const uploadingClassName = joinClasses(`${prefixCls}-list-item-thumbnail`, {
          [`${prefixCls}-list-item-file`]: mergedStatus !== "uploading",
        });
        icon = viewOps.createElement(
          "div",
          {
            className: uploadingClassName,
          },
          iconNode,
        );
      } else {
        const thumbnail = isImgUrl?.(file)
          ? viewOps.createElement("img", {
              src: file.thumbUrl || file.url,
              alt: file.name,
              className: `${prefixCls}-list-item-image`,
              crossOrigin: file.crossOrigin,
            })
          : iconNode;
        const aClassName = joinClasses(`${prefixCls}-list-item-thumbnail`, {
          [`${prefixCls}-list-item-file`]: isImgUrl && !isImgUrl(file),
        });
        icon = viewOps.createElement(
          "a",
          {
            className: aClassName,
            onClick: (e) => onPreview(file, e),
            href: file.url || file.thumbUrl,
            target: "_blank",
            rel: "noopener noreferrer",
          },
          thumbnail,
        );
      }
    }
    const listItemClassName = joinClasses(
      `${prefixCls}-list-item`,
      `${prefixCls}-list-item-${mergedStatus}`,
      itemClassNames?.item,
    );
    let linkProps = file.linkProps;
    let _invalidLinkProps = false;
    if (isString(linkProps)) {
      try {
        linkProps = JSON.parse(linkProps);
      } catch {
        linkProps = {};
        _invalidLinkProps = true;
      }
    }
    const removeIcon = (isFunction(showRemoveIcon) ? showRemoveIcon(file) : showRemoveIcon)
      ? actionIconRender(
          (isFunction(customRemoveIcon) ? customRemoveIcon(file) : customRemoveIcon) ||
            viewOps.createElement(DeleteOutlined, null),
          () => onClose(file),
          prefixCls,
          locale.removeFile,
          true,
        )
      : null;
    const downloadIcon =
      (isFunction(showDownloadIcon) ? showDownloadIcon(file) : showDownloadIcon) &&
      mergedStatus === "done"
        ? actionIconRender(
            (isFunction(customDownloadIcon) ? customDownloadIcon(file) : customDownloadIcon) ||
              viewOps.createElement(DownloadOutlined, null),
            () => onDownload(file),
            prefixCls,
            locale.downloadFile,
          )
        : null;
    const downloadOrDelete =
      listType !== "picture-card" &&
      listType !== "picture-circle" &&
      viewOps.createElement(
        "span",
        {
          key: "download-delete",
          className: joinClasses(`${prefixCls}-list-item-actions`, {
            picture: listType === "picture",
          }),
        },
        downloadIcon,
        removeIcon,
      );
    const extraContent = isFunction(customExtra) ? customExtra(file) : customExtra;
    const extra =
      isReactRenderable(extraContent) &&
      viewOps.createElement(
        "span",
        {
          className: `${prefixCls}-list-item-extra`,
        },
        extraContent,
      );
    const listItemNameClass = joinClasses(`${prefixCls}-list-item-name`);
    const onPreviewKeyDown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onPreview(file, e);
      }
    };
    const spanProps = hasPreview
      ? {
          role: "button",
          tabIndex: 0,
          onClick: (e) => onPreview(file, e),
          onKeyDown: onPreviewKeyDown,
        }
      : {};
    const fileName = file.url
      ? viewOps.createElement(
          "a",
          {
            key: "view",
            target: "_blank",
            rel: "noopener noreferrer",
            className: listItemNameClass,
            title: file.name,
            ...linkProps,
            href: file.url,
            onClick: (e) => {
              linkProps?.onClick?.(e);
              if (!e.defaultPrevented) {
                onPreview(file, e);
              }
            },
          },
          file.name,
          extra,
        )
      : viewOps.createElement(
          "span",
          {
            key: "view",
            className: listItemNameClass,
            ...spanProps,
            title: file.name,
          },
          file.name,
          extra,
        );
    const previewIcon =
      (isFunction(showPreviewIcon) ? showPreviewIcon(file) : showPreviewIcon) &&
      (file.url || file.thumbUrl)
        ? viewOps.createElement(
            "a",
            {
              href: file.url || file.thumbUrl,
              target: "_blank",
              rel: "noopener noreferrer",
              onClick: (e) => onPreview(file, e),
              title: locale.previewFile,
              "aria-label": locale.previewFile || undefined,
            },
            isFunction(customPreviewIcon)
              ? customPreviewIcon(file)
              : customPreviewIcon || viewOps.createElement(EyeOutlined, null),
          )
        : null;
    const pictureCardActions =
      (listType === "picture-card" || listType === "picture-circle") &&
      mergedStatus !== "uploading" &&
      viewOps.createElement(
        "span",
        {
          className: `${prefixCls}-list-item-actions`,
        },
        previewIcon,
        mergedStatus === "done" && downloadIcon,
        removeIcon,
      );
    const { getPrefixCls } = viewOps.useContext(ConfigContext);
    const rootPrefixCls = getPrefixCls();
    const dom = viewOps.createElement(
      "div",
      {
        className: listItemClassName,
        style: styles?.item,
      },
      icon,
      fileName,
      downloadOrDelete,
      pictureCardActions,
      showProgress &&
        viewOps.createElement(
          CSSMotion,
          {
            motionName: `${rootPrefixCls}-fade`,
            visible: mergedStatus === "uploading",
            motionDeadline: 2000,
          },
          ({ className: motionClassName }) => {
            const loadingProgress =
              "percent" in file
                ? viewOps.createElement(Progress, {
                    type: "line",
                    percent: file.percent,
                    "aria-label": file["aria-label"],
                    "aria-labelledby": file["aria-labelledby"],
                    ...progressProps,
                  })
                : null;
            return viewOps.createElement(
              "div",
              {
                className: joinClasses(`${prefixCls}-list-item-progress`, motionClassName),
              },
              loadingProgress,
            );
          },
        ),
    );
    const message =
      file.response && typeof file.response === "string"
        ? file.response
        : file.error?.statusText || file.error?.message || locale.uploadError;
    const item =
      mergedStatus === "error"
        ? viewOps.createElement(
            Tooltip,
            {
              title: message,
              getPopupContainer: (node) => node.parentNode,
            },
            dom,
          )
        : dom;
    return {
      element: viewOps.createElement(
        "div",
        {
          className: joinClasses(`${prefixCls}-list-item-container`, className),
          style: style,
          ref: ref,
        },
        itemRender
          ? itemRender(item, file, items, {
              download: onDownload.bind(null, file),
              preview: onPreview.bind(null, file),
              remove: onClose.bind(null, file),
            })
          : item,
      ),
      mergedStatus,
      showProgress,
      iconNode,
      icon,
      removeIcon,
      downloadIcon,
      previewIcon,
      downloadOrDelete,
      pictureCardActions,
      fileName,
      extra,
      dom,
      message,
      progressProps,
      removeButtonPrototype: preparingPrototype
        ? actionIconRender(
            (isFunction(customRemoveIcon) ? customRemoveIcon(file) : customRemoveIcon) ||
              viewOps.createElement(DeleteOutlined, null),
            () => onClose(file),
            prefixCls,
            locale.removeFile,
            true,
          )
        : null,
      downloadButtonPrototype: preparingPrototype
        ? actionIconRender(
            (isFunction(customDownloadIcon) ? customDownloadIcon(file) : customDownloadIcon) ||
              viewOps.createElement(DownloadOutlined, null),
            () => onDownload(file),
            prefixCls,
            locale.downloadFile,
          )
        : null,
    };
  };
  const renderInput =
    input.hasPreview === true && typeof input.onPreview !== "function"
      ? { ...preparedInput, onPreview: () => {} }
      : preparedInput;
  const props = context.dragger ? Dragger(renderInput, { current: null }).props : renderInput;
  const state = InternalUpload(props, { current: null }),
    root = state.element;
  if (root.type !== "span") throw Error("upload: actual wrapper missing");
  const listNode = findNodes(root, UploadList)[0],
    triggerPlacement = isNode(listNode?.props.appendAction) ? "list" : "root";
  let trigger = triggerPlacement === "list" ? listNode.props.appendAction : children(root)[0];
  const uploadNode = findNodes(root, RcUpload)[0];
  if (!uploadNode) throw Error("upload: actual rc input source missing");
  const rcProps = nativeRcProps(uploadNode.props),
    owner = {
      props: rcProps,
      state: { uid: "ssr" },
      saveFileInput: () => {},
      onChange: () => {},
      onClick: () => {},
      onKeyDown: () => {},
      onFileDrop: () => {},
      onFileDragOver: () => {},
    };
  const render = function () {
    const {
      component: Tag,
      prefixCls,
      className,
      classNames = {},
      disabled,
      id,
      name,
      style,
      styles = {},
      multiple,
      accept,
      capture,
      children,
      directory,
      openFileDialogOnClick,
      onMouseEnter,
      onMouseLeave,
      hasControlInside,
      ...otherProps
    } = this.props;
    const acceptFormat = typeof accept === "string" ? accept : accept?.format;
    const cls = joinClasses(prefixCls, {
      [`${prefixCls}-disabled`]: disabled,
      [className]: className,
    });
    const dirProps = directory
      ? {
          directory: "directory",
          webkitdirectory: "webkitdirectory",
        }
      : {};
    const events = disabled
      ? {}
      : {
          onClick: openFileDialogOnClick ? this.onClick : () => {},
          onKeyDown: openFileDialogOnClick ? this.onKeyDown : () => {},
          onMouseEnter,
          onMouseLeave,
          onDrop: this.onFileDrop,
          onDragOver: this.onFileDragOver,
          tabIndex: hasControlInside ? undefined : "0",
        };
    return viewOps.createElement(
      Tag,
      Object.assign({}, events, {
        className: cls,
        role: hasControlInside ? undefined : "button",
        style: style,
      }),
      viewOps.createElement(
        "input",
        Object.assign(
          {},
          pickAttrs(otherProps, {
            aria: true,
            data: true,
          }),
          {
            id: id,
            name: name,
            disabled: disabled,
            type: "file",
            ref: this.saveFileInput,
            onClick: (e) => e.stopPropagation(),
            key: this.state.uid,
            style: {
              display: "none",
              ...styles.input,
            },
            className: classNames.input,
            accept: acceptFormat,
          },
          dirProps,
          {
            multiple: multiple,
            onChange: this.onChange,
          },
          capture != null
            ? {
                capture,
              }
            : {},
        ),
      ),
      children,
    );
  };
  const rcNode = render.call(owner),
    inputNode = children(rcNode)[0];
  if (inputNode.type !== "input" || inputNode.props.type !== "file")
    throw Error("upload: actual file input projection missing");
  let listPlan = { enabled: false, appendAction: null },
    items = [],
    prototypeRemoveButtonProps = null,
    prototypeDownloadButtonProps = null,
    prototypeProgressProps = null;
  const preparedList = listNode ?? state.listPrototype;
  if (preparedList) {
    const renderedList = InternalUploadList(preparedList.props, { current: null }),
      motion = children(renderedList)[0];
    if (renderedList.type !== "div" || motion.type !== CSSMotionList)
      throw Error("upload: actual list projection missing");
    const appendAction = children(renderedList)[1];
    if (
      isNode(appendAction) &&
      (appendAction.type !== CSSMotion || appendAction.props.forceRender !== true)
    )
      throw Error("upload: actual append action motion missing");
    const appendChild = isNode(appendAction) ? stableMotionChild(appendAction) : null;
    if (triggerPlacement === "list") {
      if (!isNode(appendChild) || appendChild.type !== trigger.type)
        throw Error("upload: original append action trigger missing");
      trigger = appendChild;
    }
    listPlan = {
      enabled: !!listNode,
      ...flatten(renderedList),
      motionName: motion.props.motionName,
      motionDeadline: motion.props.motionDeadline,
      motionAppear: motion.props.motionAppear,
      appendAction: isNode(appendAction)
        ? {
            ...appendAction,
            props: { ...cleanProps(appendAction.props), children: clean(appendChild) },
          }
        : null,
    };
    const prototypeFile = { uid: "__upload-prototype", name: "", status: "uploading", percent: 0 };
    itemFile = prototypeFile;
    preparingPrototype = true;
    const prototypeList = InternalUploadList(
        {
          ...preparedList.props,
          isImageUrl: undefined,
          iconRender: undefined,
          removeIcon: undefined,
          downloadIcon: undefined,
          previewIcon: undefined,
          extra: undefined,
          itemRender: undefined,
          showRemoveIcon: true,
          showDownloadIcon: true,
          showPreviewIcon: true,
        },
        { current: null },
      ),
      prototypeMotion = children(prototypeList)[0];
    const prototypeNode = prototypeMotion.props.children({
        key: prototypeFile.uid,
        file: prototypeFile,
        className: "",
        style: undefined,
      }),
      prototypeRow = Item(prototypeNode.props, { current: null });
    preparingPrototype = false;
    prototypeRemoveButtonProps = cleanProps(prototypeRow.removeButtonPrototype.props);
    prototypeDownloadButtonProps = cleanProps(prototypeRow.downloadButtonPrototype.props);
    prototypeProgressProps = nativeProgressProps(prototypeFile, prototypeRow.progressProps);
    for (const file of listNode?.props.items ?? []) {
      itemFile = file;
      const itemNode = motion.props.children({
          key: file.uid,
          file,
          className: "",
          style: undefined,
        }),
        row = Item(itemNode.props, { current: null });
      const progressProps = nativeProgressProps(file, row.progressProps),
        progressMotion = findNodes(row.dom, CSSMotion)[0];
      const actions = row.pictureCardActions || row.downloadOrDelete || null,
        actionNodes = actions ? children(actions).filter(isNode) : [],
        actionOrder = actionNodes.map((action) => {
          if (action === row.previewIcon) return "preview";
          if (action === row.downloadIcon) return "download";
          if (action === row.removeIcon) return "remove";
          throw Error("upload: unknown original action");
        });
      const previewLink = actionNodes.includes(row.previewIcon)
          ? { ...flatten(row.previewIcon), children: clean(row.previewIcon.props.children) }
          : null,
        itemContent = roles.includes("item") ? { itemContent: clean(content(file, "item")) } : {};
      items.push({
        file,
        uid: file.uid,
        status: row.mergedStatus,
        icon: clean(row.icon),
        iconName: isNode(row.iconNode) ? row.iconNode.type : undefined,
        displayName: file.name,
        nameProps: flatten(row.fileName),
        extra: clean(row.extra),
        ...itemContent,
        linkAttrs: row.fileName.type === "a" ? flatten(row.fileName) : undefined,
        actions: actions ? flatten(actions) : null,
        actionOrder,
        previewLink,
        rootClass: row.element.props.className,
        rootStyle: row.element.props.style,
        className: row.dom.props.className,
        style: row.dom.props.style,
        styleOrder: Object.keys(row.dom.props.style ?? {}),
        tooltipTitle: row.element.props.children.type === Tooltip ? row.message : undefined,
        removeButtonProps: row.removeIcon ? cleanProps(row.removeIcon.props) : null,
        downloadButtonProps: row.downloadIcon ? cleanProps(row.downloadIcon.props) : null,
        progressProps,
        showProgress: !!progressMotion && !!progressMotion.props.visible && !!progressProps,
        structure: clean(row.element),
      });
    }
  }
  const { children: rcChildren, ...rcAttrs } = cleanProps(rcNode.props);
  const dragContainer = props.type === "drag" ? children(rcNode)[1] : undefined;
  if (
    props.type === "drag" &&
    (!isNode(dragContainer) ||
      dragContainer.type !== "div" ||
      dragContainer.props.className !== `${state.prefixCls}-drag-container`)
  )
    throw Error("upload: actual Dragger content container missing");
  const semanticProps = cleanProps(state.mergedProps);
  return {
    fileList: state.mergedFileList,
    disabled: state.mergedDisabled,
    listType: state.mergedProps.listType,
    semanticProps,
    root: flatten(root),
    trigger: flatten(trigger),
    triggerPlacement,
    rc: {
      tag: rcNode.type,
      ...rcAttrs,
      disabled: rcProps.disabled,
      hasControlInside: rcProps.hasControlInside,
      openFileDialogOnClick: rcProps.openFileDialogOnClick,
      multiple: rcProps.multiple,
      directory: rcProps.directory,
      pastable: rcProps.pastable,
      capture: rcProps.capture,
      accept: rcProps.accept,
      action: rcProps.action,
      data: rcProps.data,
      name: rcProps.name,
      method: rcProps.method || "post",
      headers: rcProps.headers,
      withCredentials: rcProps.withCredentials,
    },
    inputProps: cleanProps(inputNode.props),
    list: listPlan,
    items,
    renderCalls,
    pendingContents,
    prototypeRemoveButtonProps,
    prototypeDownloadButtonProps,
    prototypeProgressProps,
    dragContainer: clean(dragContainer),
  };
}
const globalReact = viewOps;
export function nativeProgressProps(file, progressProps) {
  const value =
    "percent" in file
      ? viewOps.createElement(Progress, {
          type: "line",
          percent: file.percent,
          "aria-label": file["aria-label"],
          "aria-labelledby": file["aria-labelledby"],
          ...progressProps,
        })
      : null;
  return value ? cleanProps(value.props) : null;
}
export function nativeItemStatus(previous, status) {
  let result = previous;
  const setMergedStatus = (value) => {
    result = value;
  };
  const effect = () => {
    if (status !== "removed") {
      setMergedStatus(status);
    }
  };
  effect();
  return result;
}
