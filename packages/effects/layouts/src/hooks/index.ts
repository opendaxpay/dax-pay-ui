import type { Component, VNode } from 'vue';
import type {
  RouteLocationNormalizedLoaded,
  RouteLocationNormalizedLoadedGeneric,
} from 'vue-router';

import { computed, defineComponent, h } from 'vue';

import { preferences, usePreferences } from '@vben/preferences';
import { getTabCacheName, getTabKey } from '@vben/stores';

/**
 * 多实例页签的包装组件缓存: 原组件 -> { 实例名: 包装组件 }
 *
 * 同一页签实例每次渲染都要拿到同一个包装组件, 否则组件会被重建
 */
const tabInstanceWrappers = new WeakMap<object, Map<string, Component>>();

/**
 * 同一路由按 query 开多个页签时, 把组件再包一层并以「实例名」命名
 *
 * keep-alive 的缓存名单按组件名匹配, 而缓存条目按页签 key 存; 组件名只有路由名时,
 * 关闭其中一个页签无法精确清除它的缓存(路由名仍在名单里), 重新打开会复活旧实例。
 * 页签 key 等于 path 的单实例页面不包装, 组件名仍为路由名, 行为不变。
 *
 * @param component 路由组件 vnode
 * @param route 当前路由
 */
function wrapTabInstance(
  component: VNode,
  route: RouteLocationNormalizedLoadedGeneric,
): VNode {
  if (!route.meta.keepAlive || getTabKey(route) === route.path) {
    return component;
  }
  const cacheName = getTabCacheName(route);
  const inner = component.type as object;
  let wrappers = tabInstanceWrappers.get(inner);
  if (!wrappers) {
    wrappers = new Map();
    tabInstanceWrappers.set(inner, wrappers);
  }
  let wrapper = wrappers.get(cacheName);
  if (!wrapper) {
    wrapper = defineComponent({
      name: cacheName,
      setup: (props, { attrs, slots }) => () => h(inner as Component, { ...props, ...attrs }, slots),
    });
    wrappers.set(cacheName, wrapper);
  }
  // 克隆 vnode 并替换组件类型(与 Vue 内部 cloneVNode 同理), 原 vnode 上的 props 与引用保持不变
  return { ...component, type: wrapper };
}

/**
 * 转换组件，自动添加 name
 * @param component
 * @param route
 */
export function transformComponent(
  component: VNode,
  route: RouteLocationNormalizedLoadedGeneric,
) {
  // 组件视图未找到，如果有设置后备视图，则返回后备视图，如果没有，则抛出错误
  if (!component) {
    console.error(
      'Component view not found，please check the route configuration',
    );
    return undefined;
  }

  const routeName = route.name as string;
  // 如果组件没有 name，则直接返回
  if (!routeName) {
    return component;
  }
  const componentName = (component?.type as any)?.name;

  // 已经设置过 name，则直接返回
  if (componentName) {
    return wrapTabInstance(component, route);
  }

  // componentName 与 routeName 一致，则直接返回
  if (componentName === routeName) {
    return wrapTabInstance(component, route);
  }

  // 设置 name
  component.type ||= {};
  (component.type as any).name = routeName;

  return wrapTabInstance(component, route);
}

/**
 * Layout相关hook
 */
export function useLayoutHook() {
  const { keepAlive } = usePreferences();
  /**
   * 是否使用动画
   */
  const getEnabledTransition = computed(() => {
    const { transition } = preferences;
    const transitionName = transition.name;
    return transitionName && transition.enable;
  });

  /**
   * 获取路由过渡动画
   * @param _route
   */
  function getTransitionName(_route: RouteLocationNormalizedLoaded) {
    // 如果偏好设置未设置，则不使用动画
    const { tabbar, transition } = preferences;
    const transitionName = transition.name;
    if (!transitionName || !transition.enable) {
      return;
    }

    // 标签页未启用或者未开启缓存，则使用全局配置动画
    if (!tabbar.enable || !keepAlive) {
      return transitionName;
    }

    // 如果页面已经加载过，则不使用动画
    // if (route.meta.loaded) {
    //   return;
    // }
    // 已经打开且已经加载过的页面不使用动画
    // const inTabs = getCachedTabs.value.includes(route.name as string);

    // return inTabs && route.meta.loaded ? undefined : transitionName;
    return transitionName;
  }

  return {
    getEnabledTransition,
    getTransitionName,
  };
}
