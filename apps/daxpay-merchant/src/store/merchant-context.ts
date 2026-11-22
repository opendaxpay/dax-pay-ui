import type { MerchantContext } from '#/api/payment/merchant/merchant.api';

import { computed, ref } from 'vue';

import { defineStore } from 'pinia';

import { MerchantContextApi } from '#/api/payment/merchant/merchant.api';

/**
 * 当前商户上下文 Store
 *
 * 懒加载缓存当前登录商户的基础上下文（不含敏感字段），供各页面共享，
 * 避免每个页面各请求一次商户资料；不做持久化，只活在内存里。
 * 与 `MerchantApi.get()` 的区别：本接口不挂 merchant:info:view 权限，登录态即可读。
 */
export const useMerchantContextStore = defineStore('app-merchant-context', () => {
  /** 当前商户上下文(未加载或加载失败为 null) */
  const context = ref<MerchantContext | null>(null);
  /** 是否加载中 */
  const loading = ref(false);
  /** 飞行中的请求(并发去重: 同一时刻只发一个请求) */
  let inflight: null | Promise<MerchantContext | null> = null;
  /** 代际计数(重置时自增, 用于丢弃重置后迟到的响应) */
  let generation = 0;

  /** 当前商户号(未加载为空串) */
  const mchNo = computed(() => context.value?.mchNo ?? '');
  /** 当前商户名称(未加载为空串) */
  const mchName = computed(() => context.value?.mchName ?? '');

  /**
   * 加载当前商户上下文
   *
   * @param force 是否强制刷新(忽略已有缓存)
   * @returns 商户上下文, 失败返回 null(不弹全局提示, 由调用页按空值降级)
   */
  async function load(force = false): Promise<MerchantContext | null> {
    if (context.value && !force) {
      return context.value;
    }
    // 并发去重: 已有请求在飞行中时直接复用, 不再发第二个请求
    if (inflight) {
      return inflight;
    }
    loading.value = true;
    const current = ++generation;
    inflight = MerchantContextApi.get()
      .then(({ data }) => {
        // 期间已重置(退出登录等), 丢弃迟到响应, 避免把上一个账号的上下文写回
        if (current !== generation) {
          return context.value;
        }
        // data 可能为 null(通用 Result 包装), 统一收敛为 null 表示未就绪
        context.value = data ?? null;
        return context.value;
      })
      .catch(() => context.value)
      .finally(() => {
        if (current === generation) {
          loading.value = false;
          inflight = null;
        }
      });
    return inflight;
  }

  /**
   * 重置 store(setup 语法需手动实现 $reset, 退出登录时由 resetAllStores 调用)
   */
  function $reset() {
    generation += 1;
    context.value = null;
    loading.value = false;
    inflight = null;
  }

  return {
    $reset,
    context,
    load,
    loading,
    mchName,
    mchNo,
  };
});
