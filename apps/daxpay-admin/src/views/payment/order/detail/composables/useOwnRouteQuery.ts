import type { LocationQuery } from 'vue-router';

import { computed } from 'vue';
import { useRoute } from 'vue-router';

/**
 * 详情页专用的路由参数读取(本地版, 不从 ui-biz 引入)
 *
 * keep-alive 页切走后组件不销毁, 而 useRoute() 返回的是全局当前路由:
 * 直接 `watch(() => route.query)` 会在切页时被目标页的 query 触发, 拿别人的 id 调本页接口。
 * 本 hook 只在「当前路由就是本页」时产出 route.query, 其余时刻产出 undefined;
 * 消费方 watcher 首行判空跳过即可, 切回本页时 query 对象更新会再次触发, 不会漏刷新。
 *
 * @param matchPath 所属路由 path(多入口共用同一组件时传数组), 缺省取组件 setup 时的 route.path
 * @returns 本页处于激活态时为 route.query, 否则为 undefined
 */
export function useOwnRouteQuery(matchPath?: string | string[]) {
  const route = useRoute();
  const ownedPaths = Array.isArray(matchPath) ? matchPath : [matchPath ?? route.path];
  return computed<LocationQuery | undefined>(() => (ownedPaths.includes(route.path) ? route.query : undefined));
}
