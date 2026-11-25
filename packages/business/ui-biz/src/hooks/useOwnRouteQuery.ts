import type { LocationQuery } from 'vue-router';

import { computed } from 'vue';
import { useRoute } from 'vue-router';

import { getTabKey } from '@vben/stores';

/**
 * 缓存页(菜单 keep_alive=true)专用的路由参数读取
 *
 * keep-alive 页切走后组件不销毁, 而 useRoute() 返回的是全局当前路由:
 * 直接 `watch(() => route.query)` 会在切页时被目标页的 query 触发, 拿别人的 id 调本页接口。
 *
 * 本 hook 只在「当前页签就是本实例」时产出 route.query, 其余时刻产出 undefined;
 * 消费方 watcher 首行判空跳过即可, 切回本页时 query 对象更新会再次触发, 不会漏刷新。
 *
 * 门控按**页签 key**(与布局组件 :key 同源)而不只按 path: 同一路由按 query 开多个页签时
 * (菜单 query_sync=false), 各实例 path 相同但页签 key 不同, 只比较 path 分不开它们,
 * 缓存实例会被另一个实例的 query 触发。单页签页面(菜单 query_sync=true)的页签 key 恒等于 path,
 * 行为与按 path 判断一致。
 *
 * @param matchPath 所属路由 path(多入口共用同一组件时传数组), 缺省取组件 setup 时的 route.path
 * @returns 本页签处于激活态时为 route.query, 否则为 undefined
 */
export function useOwnRouteQuery(matchPath?: string | string[]) {
  const route = useRoute();
  const ownedPaths = Array.isArray(matchPath)
    ? matchPath
    : [matchPath ?? route.path];
  // 组件 setup 时捕获本实例的页签 key(实例存活期间不变, key 变化即重建实例)
  const ownedTabKey = getTabKey(route);
  return computed<LocationQuery | undefined>(() =>
    ownedPaths.includes(route.path) && getTabKey(route) === ownedTabKey
      ? route.query
      : undefined,
  );
}
