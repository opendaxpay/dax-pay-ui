<script lang="ts" setup>
  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import DetailSection from '#/components/detail/DetailSection.vue';

  import DetailEmpty from '../DetailEmpty.vue';

  defineOptions({ name: 'PayRawTab' });

  /**
   * 支付详情 · 原始数据 Tab
   *
   * 订单与资金交易的支付参数报文(payBody) + 通道错误信息;
   * 报文原样只读展示, 不在此发起任何操作。
   *
   * 不做脱敏: payBody 是支付链接/JSAPI 参数等公开下单项(商户侧同样拿得到), 后端也原样返回;
   * 原始数据页签的用途就是核对原文, 打星反而失去排查价值。
   */
  const props = defineProps<{
    /** 订单侧错误信息 */
    orderErrorMsg?: string;
    /** 订单侧支付参数体 */
    orderPayBody?: string;
    /** 订单侧支付参数体类型 */
    orderPayBodyType?: string;
    /** 交易侧错误信息 */
    tradeErrorMsg?: string;
    /** 交易侧支付参数体 */
    tradePayBody?: string;
    /** 交易侧支付参数体类型 */
    tradePayBodyType?: string;
  }>();

  /**
   * 报文美化(JSON 缩进; 非 JSON 原样展示)
   */
  function prettyPayload(text?: string): string {
    if (!text) {
      return '-';
    }
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  }

  /** 有值的报文块(交易侧 payBody 由后端从业务容器回填, 与订单侧同值时只保留订单侧一份) */
  const payloadBlocks = computed(() => {
    const orderBlock = {
      body: props.orderPayBody,
      key: 'order',
      title: $t('payment.order.detail.raw.orderPayBody'),
      type: props.orderPayBodyType,
    };
    const tradeBlock = {
      body: props.tradePayBody,
      key: 'trade',
      title: $t('payment.order.detail.raw.tradePayBody'),
      type: props.tradePayBodyType,
    };
    const blocks = [orderBlock, tradeBlock].filter((block) => !!block.body);
    // 资金交易无独立 pay_body 列, 详情接口按容器回填(见 TradeOrderDetailAssembler#fillFromNormal),
    // 两值相同即同一条报文, 去重避免页面出现两份一模一样的支付参数
    if (blocks.length === 2 && orderBlock.body === tradeBlock.body) {
      return [orderBlock];
    }
    return blocks;
  });

  /** 错误信息(订单与交易两侧任一存在即展示, 两行都有关键信息时不合并丢失) */
  const errorMessages = computed(() => [
    ...new Set([props.orderErrorMsg, props.tradeErrorMsg].filter((item): item is string => !!item)),
  ]);
</script>

<template>
  <div>
    <DetailSection :title="$t('payment.order.detail.raw.payloadTitle')">
      <template v-if="payloadBlocks.length > 0">
        <details
          v-for="block in payloadBlocks"
          :key="block.key"
          class="mb-2 rounded-md border border-gray-100 dark:border-gray-500/30"
          open
        >
          <summary class="cursor-pointer px-3 py-2 text-xs font-medium">
            {{ block.title }}{{ block.type ? `(${block.type})` : '' }}
          </summary>
          <pre class="max-h-[420px] overflow-auto whitespace-pre-wrap break-all px-3 pb-3 text-xs">{{
            prettyPayload(block.body)
          }}</pre>
        </details>
      </template>
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noPayBody')" />
    </DetailSection>

    <DetailSection :title="$t('payment.order.detail.raw.errorTitle')">
      <a-alert v-for="(message, index) in errorMessages" :key="index" type="error" show-icon :message="message" />
      <DetailEmpty v-if="errorMessages.length === 0" :text="$t('payment.order.detail.empty.noError')" />
    </DetailSection>
  </div>
</template>
