<script lang="ts" setup>
  import type { DetailField, PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { capabilityText, dateTimeText, providerText, statusText } from '../detailDictionaries';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayOrderInfoTab' });

  /**
   * 支付详情 · 订单信息
   *
   * 只放头部(单号/交易形态)、左栏(金额/通道三项/通道商户号/通道订单号)、
   * 步骤条(创建/支付成功时间)没有的字段; 空值行不渲染, 分组内全部为空则整组隐藏。
   * 商品明细为下单时快照, 已独立成「商品」页签(见 [PayGoodsTab]), 此处不再重复。
   */
  const props = defineProps<{ detail: PayOrderView }>();

  // 是否网关订单(按交易形态或网关类型判别)
  const isGateway = computed(() => props.detail.tradeType === 'gateway' || !!props.detail.gatewayType);

  // 业务信息
  const businessFields = computed<DetailField[]>(() => {
    const d = props.detail;
    return [
      { label: $t('payment.order.field.title'), value: d.title || undefined },
      { label: $t('payment.order.field.app'), value: d.appName || d.appId || undefined },
      {
        label: $t('payment.order.field.gatewayType'),
        value: isGateway.value ? statusText('payment.order.gatewayType.', d.gatewayType) : undefined,
      },
      { label: $t('payment.order.field.source'), value: statusText('payment.order.detail.source.', d.source) },
      { label: $t('payment.order.field.expiredTime'), value: dateTimeText(d.expiredTime), mono: true },
      { label: $t('payment.order.field.closeTime'), value: dateTimeText(d.closeTime), mono: true },
      { label: $t('payment.order.field.description'), value: d.description || undefined, wide: true },
    ];
  });

  // 支付参数(支付产品/通道/方式在左栏, 此处不重复)
  const payParamFields = computed<DetailField[]>(() => {
    const d = props.detail;
    return [
      { label: $t('payment.order.field.capability'), value: capabilityText(d.capability) },
      { label: $t('payment.order.field.provider'), value: providerText(d.provider) },
      { label: $t('payment.order.detail.field.limitPay'), value: d.limitPay || undefined },
      {
        label: $t('payment.order.detail.field.userIdentity'),
        value: d.openid || d.buyerId || undefined,
        mono: true,
      },
      { label: $t('payment.order.field.clientIp'), value: d.clientIp || undefined, mono: true },
      { label: $t('payment.order.field.terminalNo'), value: d.terminalNo || undefined, mono: true },
      { label: $t('payment.order.field.storeNo'), value: d.storeNo || undefined, mono: true },
      { label: $t('payment.order.field.qrCode'), value: d.qrCode || undefined, mono: true },
      { label: $t('payment.order.detail.field.authCode'), value: d.authCode || undefined, mono: true },
      {
        label: $t('payment.order.detail.field.clientEnv'),
        value: isGateway.value ? d.clientEnv || undefined : undefined,
      },
      { label: $t('payment.order.detail.field.device'), value: isGateway.value ? d.device || undefined : undefined },
    ];
  });

  // 通知与回跳(均为长文本, 逐行独占)
  const notifyFields = computed<DetailField[]>(() => {
    const d = props.detail;
    return [
      { label: $t('payment.order.field.notifyUrl'), value: d.notifyUrl || undefined, mono: true, wide: true },
      { label: $t('payment.order.field.returnUrl'), value: d.returnUrl || undefined, mono: true, wide: true },
      { label: $t('payment.order.field.attach'), value: d.attach || undefined, mono: true, wide: true },
      { label: $t('payment.order.detail.field.extraParam'), value: d.extraParam || undefined, mono: true, wide: true },
    ];
  });

  // 通道回执(通道商户号/通道订单号在左栏, 上送订单号即平台业务单号, 此处均不重复)
  const channelFields = computed<DetailField[]>(() => {
    const d = props.detail;
    return [
      { label: $t('payment.order.field.channelAppId'), value: d.channelAppId || undefined, mono: true },
      { label: $t('payment.order.field.transOrderNo'), value: d.transOrderNo || undefined, mono: true },
      { label: $t('payment.order.field.outTerminalNo'), value: d.outTerminalNo || undefined, mono: true },
      // 买家标识与「用户标识」同值时只留一处
      {
        label: $t('payment.order.detail.field.buyer'),
        value: d.buyerId && d.openid ? d.buyerId : undefined,
        mono: true,
      },
      { label: $t('payment.order.field.tradeProduct'), value: d.tradeProduct || undefined },
      { label: $t('payment.order.field.tradeWay'), value: d.tradeWay || undefined },
      { label: $t('payment.order.field.bankType'), value: d.bankType || undefined },
      { label: $t('payment.order.detail.field.promotionType'), value: d.promotionType || undefined },
      { label: $t('payment.order.field.errorMsg'), value: d.errorMsg || undefined, wide: true },
    ];
  });
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection :title="$t('payment.order.detail.order.business')" :fields="businessFields" />
    <DetailSection :title="$t('payment.order.detail.order.payParam')" :fields="payParamFields" />
    <DetailSection :title="$t('payment.order.detail.order.notify')" :fields="notifyFields" />
    <DetailSection :title="$t('payment.order.detail.order.channelReceipt')" :fields="channelFields" />
  </div>
</template>
