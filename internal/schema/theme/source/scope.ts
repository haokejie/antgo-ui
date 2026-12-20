import { prepareComponentToken as upload } from "./components/upload";
import { prepareComponentToken as treeSelect } from './components/treeselect';
import { prepareComponentToken as cascader } from './components/cascader';
import { prepareComponentToken as listy } from './components/listy';
import { prepareComponentToken as colorPicker } from "./components/colorpicker";
import { prepareComponentToken as table } from "./components/table";
import { prepareComponentToken as datePicker } from "./components/datepicker";
import { prepareComponentToken as calendar } from "./components/calendar";
import { prepareComponentToken as mentions } from "./components/mentions";
import { prepareComponentToken as carousel } from "./components/carousel";
import { prepareComponentToken as tour } from "./components/tour";
import { prepareComponentToken as transfer } from "./components/transfer";
import { prepareComponentToken as notification } from "./components/notification";
import { prepareComponentToken as image } from "./components/image";
import { prepareComponentToken as typography } from "./components/typography";
import { prepareComponentToken as masonry } from "./components/masonry";
import { prepareComponentToken as listDefaults } from './components/list';
import { prepareComponentToken as treeDefaults } from './components/tree';
import { prepareComponentToken as sliderDefaults } from './components/slider';
import { prepareComponentToken as inputnumber } from "./components/inputnumber";
import { prepareComponentToken as modal } from "./components/modal";
import { prepareComponentToken as pagination } from "./components/pagination";
import { prepareComponentToken as drawer } from "./components/drawer";
import { prepareComponentToken as splitter } from "./components/splitter";
import { prepareComponentToken as popconfirm } from "./components/popconfirm";
import { prepareComponentToken as breadcrumb } from "./components/breadcrumb";
import { prepareComponentToken as dropdown } from "./components/dropdown";
import { prepareComponentToken as backtop } from "./components/backtop";
import { prepareComponentToken as menu } from "./components/menu";
import { prepareComponentToken as rate } from "./components/rate";
import { prepareComponentToken as anchor } from "./components/anchor";
import { prepareComponentToken as qrcode } from "./components/qrcode";
import { prepareComponentToken as collapse } from "./components/collapse";
import { prepareComponentToken as statistic } from "./components/statistic";
import { prepareComponentToken as timeline } from "./components/timeline";
import { prepareComponentToken as select } from './components/select';
import { prepareComponentToken as affix } from './components/affix';
import { prepareComponentToken as tabs } from './components/tabs';
import { prepareComponentToken as card } from './components/card';
import { prepareComponentToken as avatar } from './components/avatar';
import { prepareComponentToken as popover } from './components/popover';
import { prepareComponentToken as progress } from './components/progress';
import { prepareComponentToken as tooltip } from './components/tooltip';
// Portable ConfigProvider inheritance and component-token order from Ant Design
// 6.7.4 useTheme/useToken and cssinjs-utils getDefaultComponentToken.
import { compute, derive } from './core';
import { applyDeprecatedTokens } from './deprecated-tokens';
import { prepareComponentToken as button } from './components/button';
import { initComponentToken as input } from './components/input';
import { prepareComponentToken as form } from './components/form';
import { prepareComponentToken as switcher } from './components/switch';
import { prepareComponentToken as message } from './components/message';
import { prepareComponentToken as skeleton } from './components/skeleton';
import { prepareComponentToken as layout } from './components/layout';
import { prepareComponentToken as divider } from './components/divider';
import { prepareComponentToken as tag } from './components/tag';
import { prepareComponentToken as alert } from './components/alert';
import { prepareComponentToken as result } from './components/result';
import { prepareComponentToken as steps } from './components/steps';
import { prepareComponentToken as segmented } from './components/segmented';
import { prepareComponentToken as descriptions } from './components/descriptions';
import { prepareComponentToken as radio } from './components/radio';
import { prepareComponentToken as spin } from './components/spin';
import { prepareComponentToken as badge } from './components/badge';

export const componentDefaults = {
  Upload: upload, App: () => ({}),
  TreeSelect: treeSelect, Cascader: cascader, ColorPicker: colorPicker, Table: table, DatePicker: datePicker, Calendar: calendar, Tour: tour, Carousel: carousel, Mentions: mentions, Transfer: transfer, Notification: notification, Image: image, Typography: typography, Listy: listy, Masonry: masonry, List: listDefaults, Tree: treeDefaults, Slider: sliderDefaults, Select: select, Affix: affix, Button: button, Input: input, InputNumber: inputnumber, Checkbox: () => ({}), Message: message, Form: form, Switch: switcher, Divider: divider, Flex: () => ({}), Empty: () => ({}), Space: () => ({}), Addon: () => ({}), Skeleton: skeleton, Grid: () => ({}), Layout: layout, Tag: tag, Alert: alert, Result: result, Descriptions: descriptions, Segmented: segmented, Pagination: pagination, Modal: modal, Drawer: drawer, Splitter: splitter, Steps: steps, Timeline: timeline, Statistic: statistic, QRCode: qrcode, FloatButton: () => ({}), BorderBeam: () => ({}), Collapse: collapse, Anchor: anchor, Rate: rate, Popconfirm: popconfirm, Breadcrumb: breadcrumb, Dropdown: dropdown, BackTop: backtop, Menu: menu, Radio: radio, Spin: spin, Badge: badge, Tooltip: tooltip, Progress: progress, Popover: popover, Avatar: avatar, Card: card, Tabs: tabs };

export function merge(parent, local) {
  const styleParent = parent ?? {};
  const base = local.inherit === false ? {} : parent ?? {};
  const components = { ...base.components };
  Object.keys(local.components ?? {}).forEach((name) => {
    const previous = components[name] ?? {};
    const next = local.components[name];
    components[name] = { ...previous, ...next, token: { ...previous.token, ...next.token } };
  });
  return {
    algorithm: local.algorithm ?? base.algorithm ?? ['default'],
    token: { ...base.token, ...local.token },
    components,
    ...((styleParent.cssVar || local.cssVar) ? { cssVar: { ...styleParent.cssVar, ...local.cssVar } } : {}),
    ...((local.hashed !== undefined || styleParent.hashed !== undefined) ? { hashed: local.hashed ?? styleParent.hashed } : {}),
    ...((local.zeroRuntime !== undefined || styleParent.zeroRuntime !== undefined) ? { zeroRuntime: local.zeroRuntime ?? styleParent.zeroRuntime } : {}),
  };
}

export function resolveComponent(name, token, effective) {
  const settings = effective.components[name] ?? {};
  let custom = settings.token ?? {};
  const algorithm = settings.algorithm;
  if (algorithm && algorithm.mode !== 'off') {
    const names = algorithm.mode === 'inherit' ? effective.algorithm : algorithm.names;
    custom = derive({ ...token, ...custom }, custom, names, name);
  }
  // Native getDefaultComponentToken prepares raw custom values before
  // getComponentToken overlays deprecated aliases onto the resolved defaults.
  const defaults = componentDefaults[name]({ ...token, ...custom });
  const compatibility = applyDeprecatedTokens(name, custom);
  custom = compatibility.token;
  const component = { ...defaults, ...custom };
  Object.keys(component).forEach((key) => {
    if (component[key] === token[key]) delete component[key];
  });
  return { token: { ...defaults, ...component }, warnings: compatibility.warnings };
}

export function resolve(parent, local) {
  const effective = merge(parent, local);
  const token = compute(effective.token, effective.algorithm);
  const components = {};
  const tokenWarnings = {};
  Object.keys(componentDefaults).forEach((name) => {
    const result = resolveComponent(name, token, effective);
    components[name] = result.token;
    if (result.warnings.length) tokenWarnings[name] = result.warnings;
  });
  return {
    effective,
    token,
    components,
    ...(Object.keys(tokenWarnings).length ? { tokenWarnings } : {}),
  };
}
