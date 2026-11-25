import { type MaybeRefOrGetter, computed, toValue, watch } from 'vue';
import { type LocationQueryRaw, useRoute, useRouter } from 'vue-router';

import { $t } from '@vben/locales';
import { getTabKey } from '@vben/stores';

import { useMessage } from './useMessage';

/** 规范化路由 query 值，空串与纯空白视为缺失 */
export function normalizeRouteQueryValue(value: unknown): string {
  return String(value ?? '').trim();
}

/** fallback 目标：纯路径字符串或带 query 的对象 */
export type RouteFallbackTarget = string | { path: string; query?: LocationQueryRaw };

export interface UseRequiredRouteQueryOptions<K extends string = string> {
  /** 必填 query 参数名 */
  keys: readonly K[];
  /** 缺失时 toast 文案 i18n key */
  messageKey: MaybeRefOrGetter<string>;
  /** 返回列表/上级页路径，支持字符串或 { path, query } 对象 */
  fallbackPath: MaybeRefOrGetter<RouteFallbackTarget>;
  /** 是否在缺失时弹出 toast，默认 true */
  showMessage?: boolean;
  /** 所属路由 path，默认取组件 setup 时的 route.path（keep-alive 场景避免误校验） */
  matchPath?: string;
}

/**
 * 校验页面必填路由 query 参数
 */
export function useRequiredRouteQuery<K extends string = string>(options: UseRequiredRouteQueryOptions<K>) {
  const route = useRoute();
  const router = useRouter();
  const { message } = useMessage();

  // 组件 setup 时捕获所属 path 与本实例的页签 key, keep-alive 缓存页离开后不参与全局路由校验;
  // 同一路由按 query 开多个页签时只比较 path 会把别的实例也判成激活
  const ownedPath = options.matchPath ?? route.path;
  const ownedTabKey = getTabKey(route);

  const isRouteActive = computed(
    () => route.path === ownedPath && getTabKey(route) === ownedTabKey,
  );

  // 本页签未激活时沿用最近一次激活时的取值: 直接读全局 route.query 会跟着当前页签的参数变化,
  // 依赖它的派生状态(如按商户号加载的门店下拉)会在后台被改写成别的页签的数据, 切回后回显丢失
  let lastActiveQuery: Record<K, string> | undefined;
  const query = computed((): Record<K, string> => {
    if (!isRouteActive.value && lastActiveQuery) {
      return lastActiveQuery;
    }
    const result = {} as Record<K, string>;
    for (const key of options.keys) {
      result[key] = normalizeRouteQueryValue(route.query[key]);
    }
    lastActiveQuery = result;
    return result;
  });

  // 本页签未激活时沿用最近一次激活时的结论(与 query 的冻结口径一致): 失活时若恒返回 true,
  // 缓存中的缺参页会在切走的瞬间把占位换成正文——离场过渡中整页正文被挂载一遍、子组件带着空参数发请求,
  // 根节点上叠了两次离开过渡, 补丁还会报 insertBefore 错误
  let lastActiveValid = true;
  const isValid = computed(() => {
    if (!isRouteActive.value) {
      return lastActiveValid;
    }
    lastActiveValid = options.keys.every((key) => !!query.value[key]);
    return lastActiveValid;
  });

  /** 跳转至 fallback 页面（支持字符串或 { path, query } 对象） */
  function goFallback() {
    router.push(toValue(options.fallbackPath));
  }

  watch(
    isValid,
    (valid) => {
      if (!isRouteActive.value) {
        return;
      }
      if (!valid && options.showMessage !== false) {
        message.warning($t(toValue(options.messageKey)));
      }
    },
    { immediate: true },
  );

  return {
    query,
    isValid,
    isRouteActive,
    goFallback,
  };
}
