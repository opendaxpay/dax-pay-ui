<script lang="ts" setup>
  import { type Component, nextTick, ref, shallowRef, watch } from 'vue';

  import { $t } from '@vben/locales';

  import { getProductConsole } from '#/views/payment/shared/productConsoleRegistry';

  const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'prev'): void;
  }>();

  const currentProduct = ref<{ channel: string; product: string }>({ product: '', channel: '' });

  /** 当前激活的配置组件(由产品能力注册表查得; 未登记产品为 undefined → 模板走 a-empty 兜底) */
  const activeComponent = shallowRef<Component>();
  const activeRef = ref<{ init: (mchNo: string, product: string, channel: string) => void }>();
  /** 待执行的 init 参数(异步组件加载完成后消费, 保证 init 不在组件挂载前空跑) */
  const pendingInit = ref<null | { channel: string; mchNo: string; product: string }>(null);

  /** 触发当前激活组件的 init */
  function runPendingInit() {
    const inst = activeRef.value;
    const params = pendingInit.value;
    if (!inst || !params) {
      return;
    }
    pendingInit.value = null;
    inst.init(params.mchNo, params.product, params.channel);
  }

  /**
   * 初始化对应通道的配置组件
   * 建档组件统一由产品能力注册表提供, 与产品工作台、商户工作台共用同一份登记
   */
  function init(product: string, mchNo: string, channel: string) {
    currentProduct.value = { product, channel };
    const comp = getProductConsole(product).createComponent;
    if (!comp) {
      // 未实现通道: 清空激活组件, 模板走 a-empty 兜底(与产品详情分发页同款策略)
      activeComponent.value = undefined;
      return;
    }
    pendingInit.value = { mchNo, product, channel };
    if (activeComponent.value === comp) {
      // 同组件已挂载(如重复进入同一通道 / 多产品共用同一表单) → 下一帧直接 init
      nextTick(runPendingInit);
    } else {
      // 切换组件 → 触发渲染; 异步组件挂载后由 watch(activeRef) 调 init
      activeComponent.value = comp;
    }
  }

  // 异步组件加载完毕挂载后, 触发其 init(flush:post 确保模板 ref 已就绪)
  watch(activeRef, runPendingInit, { flush: 'post' });

  defineExpose({ init });
</script>

<template>
  <component v-if="activeComponent" :is="activeComponent" ref="activeRef" @prev="emit('prev')" @close="emit('close')" />
  <!-- 未实现通道兜底: 空状态提示 + 底部返回上一步(按钮形态与常规步骤页一致) -->
  <div v-else class="flex flex-col" style="min-height: 400px">
    <!-- 国际化：该通道暂未支持在线开通 -->
    <div class="flex flex-1 items-center justify-center">
      <a-empty :description="$t('payment.merchant.channelMerchant.createNotSupportYet')" />
    </div>
    <div class="flex justify-center gap-4 pt-6 border-t border-border">
      <a-button @click="emit('prev')">{{ $t('payment.merchant.channelMerchant.prevStep') }}</a-button>
    </div>
  </div>
</template>
