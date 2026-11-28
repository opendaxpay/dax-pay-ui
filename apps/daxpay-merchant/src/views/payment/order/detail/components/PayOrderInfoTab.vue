<script lang="ts" setup>
  import type { DetailField, PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import {
    capabilityText,
    dateTimeText,
    moneyText,
    providerText,
    statusText,
    sumAmount,
    toAmount,
  } from '../detailDictionaries';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayOrderInfoTab' });

  /**
   * 支付详情 · 订单信息
   *
   * 只放头部(单号/交易形态)、左栏(金额/通道三项/通道商户号/通道订单号)、
   * 步骤条(创建/支付成功时间)没有的字段; 空值行不渲染, 分组内全部为空则整组隐藏。
   * 商品明细为下单时快照, 商户未传时整组不渲染。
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

  // 商品明细行(带表格 key 与小计; 商品编码允许重复, 不用编码作 key)
  interface GoodsRow {
    key: number;
    goodsId?: string;
    goodsName?: string;
    quantity?: number;
    /** 小计(分) = 单价 × 数量 */
    subtotal: number;
    unitPrice?: number;
  }

  // 商品明细表格列
  interface GoodsColumn {
    align?: 'right';
    dataIndex?: string;
    key: string;
    title: string;
    width?: number;
  }

  // 商品明细行(后端 Long 可能序列化为字符串, 计算前统一归一到数字)
  const goodsRows = computed<GoodsRow[]>(() =>
    (props.detail.goodsDetail ?? []).map((item, index) => ({
      goodsId: item.goodsId,
      goodsName: item.goodsName,
      key: index,
      quantity: toAmount(item.quantity),
      subtotal: (toAmount(item.unitPrice) ?? 0) * (toAmount(item.quantity) ?? 0),
      unitPrice: toAmount(item.unitPrice),
    })),
  );

  // 商品明细列
  const goodsColumns = computed<GoodsColumn[]>(() => [
    { dataIndex: 'goodsName', key: 'goodsName', title: $t('payment.order.detail.goods.name') },
    {
      dataIndex: 'goodsId',
      key: 'goodsId',
      title: $t('payment.order.detail.goods.goodsId'),
      width: 180,
    },
    {
      align: 'right',
      dataIndex: 'unitPrice',
      key: 'unitPrice',
      title: $t('payment.order.detail.goods.unitPrice'),
      width: 120,
    },
    {
      align: 'right',
      dataIndex: 'quantity',
      key: 'quantity',
      title: $t('payment.order.detail.goods.quantity'),
      width: 90,
    },
    {
      align: 'right',
      dataIndex: 'subtotal',
      key: 'subtotal',
      title: $t('payment.order.detail.goods.subtotal'),
      width: 130,
    },
  ]);

  // 商品件数合计
  const goodsCount = computed(() => sumAmount(props.detail.goodsDetail, (row) => row.quantity));

  // 商品金额合计(分)
  const goodsAmount = computed(() =>
    (props.detail.goodsDetail ?? []).reduce(
      (sum, item) => sum + (toAmount(item.unitPrice) ?? 0) * (toAmount(item.quantity) ?? 0),
      0,
    ),
  );
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection :title="$t('payment.order.detail.order.business')" :fields="businessFields" />
    <DetailSection
      v-if="goodsRows.length > 0"
      :hint="$t('payment.order.detail.goods.total', { amount: moneyText(goodsAmount) ?? '-', count: goodsCount })"
      :title="$t('payment.order.detail.goods.title')"
    >
      <a-table
        :columns="goodsColumns"
        :data-source="goodsRows"
        :pagination="false"
        row-key="key"
        size="small"
        table-layout="fixed"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'goodsId'">
            <span class="font-mono text-xs">{{ (record as GoodsRow).goodsId || '-' }}</span>
          </template>
          <template v-else-if="column.key === 'unitPrice'">
            <span class="font-mono">{{ moneyText((record as GoodsRow).unitPrice) ?? '-' }}</span>
          </template>
          <template v-else-if="column.key === 'quantity'">
            <span class="font-mono">{{ (record as GoodsRow).quantity ?? '-' }}</span>
          </template>
          <template v-else-if="column.key === 'subtotal'">
            <span class="font-mono font-medium">{{ moneyText((record as GoodsRow).subtotal) ?? '-' }}</span>
          </template>
        </template>
      </a-table>
    </DetailSection>
    <DetailSection :title="$t('payment.order.detail.order.payParam')" :fields="payParamFields" />
    <DetailSection :title="$t('payment.order.detail.order.notify')" :fields="notifyFields" />
    <DetailSection :title="$t('payment.order.detail.order.channelReceipt')" :fields="channelFields" />
  </div>
</template>
