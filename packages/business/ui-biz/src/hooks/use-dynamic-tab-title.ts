import { useRoute } from 'vue-router';

import { useTabs } from '@vben/hooks';
import { $t } from '@vben/locales';
import { getTabKey } from '@vben/stores';

/**
 * 动态页签标题: 将「对象名 · 功能名」写入当前页签
 *
 * 适用于同一路由按 query 参数开多实例的页面(工作台/详情类),
 * 在数据加载成功且取到展示名后调用; 查无记录不调用, 页签回落菜单标题。
 * 对象名不在此截断: 页签栏组件对超长标题做 CSS 截断(省略号),
 * 并将完整标题挂 title 属性供悬浮查看, JS 层截断反而会丢失悬浮全名
 *
 * 写入只作用于本页签: setTabTitle 打在全局当前路由的页签上, 而名称解析是异步的,
 * 缓存实例迟到的回调会把标题写到别的页签上; 这里按页签 key 判断, 本页签未激活时直接跳过。
 *
 * @param suffix 功能名后缀(如「服务商工作台」); 缺省取菜单标题, 保证与侧栏一致
 */
export function useDynamicTabTitle(suffix?: string) {
  const route = useRoute();
  const { setTabTitle } = useTabs();
  // 组件 setup 时捕获本实例的页签 key(实例存活期间不变)
  const ownedTabKey = getTabKey(route);

  /**
   * 解析功能名后缀: 显式传入的已是成品文案; 缺省取菜单标题,
   * 而菜单标题在 open 侧是 i18n key, 必须翻译后再写入页签(否则页签显示裸 key)
   */
  function resolveSuffix() {
    return suffix ?? $t(String(route.meta.title ?? ''));
  }

  /**
   * 本页签是否处于激活态(非激活时不改标题, 防止写到全局当前页签上)
   */
  function isOwnTabActive() {
    return getTabKey(route) === ownedTabKey;
  }

  /**
   * 设置当前页签标题为「对象名 · 功能名」, 名字为空时不设置
   */
  function setTabObjectTitle(name: string) {
    if (!name || !isOwnTabActive()) {
      return;
    }
    setTabTitle(`${name} · ${resolveSuffix()}`);
  }

  /**
   * 恢复页签标题为功能名
   *
   * 供开了 query_sync 的单页签 Hub 类页面使用: 携对象参数进入时动态化,
   * 参数移除后(切 Tab/菜单直连复用同一页签)须恢复菜单标题, 防止动态标题残留
   */
  function resetTabTitle() {
    if (!isOwnTabActive()) {
      return;
    }
    setTabTitle(resolveSuffix());
  }

  return { setTabObjectTitle, resetTabTitle };
}
