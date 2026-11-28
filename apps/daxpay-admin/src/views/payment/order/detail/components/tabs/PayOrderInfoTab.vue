<script lang="ts" setup>
  import type { DescItem } from '../../types';

  import type { GatewayOrderResult } from '#/api/payment/order/gateway-order.api';
  import type { NormalOrderResult, OrderGoodsItem } from '#/api/payment/order/normal-order.api';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { useOrderLabels } from '../../../composables/useOrderLabels';
  import {
    capabilityText,
    formatMoney,
    formatTime,
    gatewayTypeText,
    hasVisibleItem,
    sourceText,
    toAmount,
  } from '../../constants';
  import DescGrid from '../DescGrid.vue';
  import DetailSection from '../DetailSection.vue';

  defineOptions({ name: 'PayOrderInfoTab' });

  /**
   * 支付详情 · 订单信息 Tab
   *
   * 业务信息 / 商品明细 / 支付参数 / 通知与回跳 / 通道回执五组;
   * 头部 / 左栏 / 步骤条已展示的事实不在此重复,
   * 普通订单与网关订单共用骨架, 按类型增减字段。空值字段不渲染, 整组没有有值项则整组不渲染。
   */
  const props = defineProps<{
    /** 网关订单(网关类型时下发) */
    gatewayOrder?: GatewayOrderResult;
    /** 普通订单(普通类型时下发) */
    normalOrder?: NormalOrderResult;
    /** 订单类型(normal/gateway) */
    orderType: string;
  }>();

  const { providerLabel } = useOrderLabels();

  /** 当前订单(按类型取, 模板中统一用 order 访问公共字段) */
  const order = computed(() => (props.orderType === 'gateway' ? props.gatewayOrder : props.normalOrder));

  /** 业务信息 */
  const businessItems = computed<DescItem[]>(() => {
    const common: DescItem[] = [
      {
        label: $t('payment.order.detail.field.mchApp'),
        value: order.value?.appName || order.value?.appId,
        mono: !order.value?.appName,
      },
      { label: $t('payment.order.field.title'), value: order.value?.title },
      { label: $t('payment.order.field.source'), value: sourceText(order.value?.source) },
      { label: $t('payment.order.field.expiredTime'), value: formatTime(order.value?.expiredTime), mono: true },
    ];
    if (props.orderType === 'gateway') {
      common.splice(3, 0, {
        label: $t('payment.order.field.gatewayType'),
        value: gatewayTypeText(props.gatewayOrder?.gatewayType),
      });
      return common;
    }
    return [
      ...common,
      { label: $t('payment.order.field.description'), value: props.normalOrder?.description, span: 2 },
    ];
  });

  /** 支付参数 */
  const payParamItems = computed<DescItem[]>(() => {
    if (props.orderType === 'gateway') {
      const gateway = props.gatewayOrder;
      return [
        { label: $t('payment.order.field.capability'), value: capabilityText(gateway?.capability) },
        { label: $t('payment.order.field.provider'), value: providerLabel(gateway?.provider) },
        { label: $t('payment.order.detail.field.limitPay'), value: gateway?.limitPay },
        { label: $t('payment.order.detail.field.clientEnv'), value: gateway?.clientEnv },
        { label: $t('payment.order.detail.field.device'), value: gateway?.device },
        { label: $t('payment.order.field.clientIp'), value: gateway?.clientIp, mono: true },
        { label: $t('payment.order.field.storeNo'), value: gateway?.storeNo, mono: true },
      ];
    }
    const normal = props.normalOrder;
    return [
      { label: $t('payment.order.field.capability'), value: capabilityText(normal?.capability) },
      { label: $t('payment.order.field.buyerId'), value: normal?.buyerId || normal?.openid, mono: true },
      { label: $t('payment.order.field.clientIp'), value: normal?.clientIp, mono: true },
      { label: $t('payment.order.field.terminalNo'), value: normal?.terminalNo, mono: true },
      { label: $t('payment.order.field.storeNo'), value: normal?.storeNo, mono: true },
      { label: $t('payment.order.field.qrCode'), value: normal?.qrCode, mono: true },
    ];
  });

  /** 通知与回跳 */
  const notifyItems = computed<DescItem[]>(() => {
    const items: DescItem[] = [
      { label: $t('payment.order.field.notifyUrl'), value: order.value?.notifyUrl, mono: true, span: 3 },
      { label: $t('payment.order.field.returnUrl'), value: order.value?.returnUrl, mono: true, span: 3 },
      { label: $t('payment.order.field.attach'), value: order.value?.attach, mono: true, span: 3 },
    ];
    if (props.orderType === 'gateway' && props.gatewayOrder?.extraParam) {
      items.push({
        label: $t('payment.order.detail.field.extraParam'),
        value: props.gatewayOrder.extraParam,
        mono: true,
        span: 3,
      });
    }
    return items;
  });

  /** 通道回执 */
  const channelItems = computed<DescItem[]>(() => {
    if (props.orderType === 'gateway') {
      const gateway = props.gatewayOrder;
      return [
        { label: $t('payment.order.field.channelAppId'), value: gateway?.channelAppId, mono: true },
        { label: $t('payment.order.field.transOrderNo'), value: gateway?.transOrderNo, mono: true },
        { label: $t('payment.order.field.relationOrderNo'), value: gateway?.relationOrderNo, mono: true },
        { label: $t('payment.order.field.buyerId'), value: gateway?.buyerId || gateway?.openid, mono: true },
        { label: $t('payment.order.field.tradeProduct'), value: gateway?.tradeProduct },
        { label: $t('payment.order.field.tradeWay'), value: gateway?.tradeWay },
        { label: $t('payment.order.field.bankType'), value: gateway?.bankType },
        { label: $t('payment.order.detail.field.promotionType'), value: gateway?.promotionType },
        { label: $t('payment.order.field.errorMsg'), value: gateway?.errorMsg, span: 3 },
      ];
    }
    const normal = props.normalOrder;
    return [
      { label: $t('payment.order.field.channelAppId'), value: normal?.channelAppId, mono: true },
      { label: $t('payment.order.field.buyerId'), value: normal?.buyerId || normal?.openid, mono: true },
      { label: $t('payment.order.field.tradeProduct'), value: normal?.tradeProduct },
      { label: $t('payment.order.field.tradeWay'), value: normal?.tradeWay },
      { label: $t('payment.order.field.bankType'), value: normal?.bankType },
      { label: $t('payment.order.field.errorMsg'), value: normal?.errorMsg, span: 3 },
    ];
  });

  /** 商品明细行(带表格 key 与小计; 商品编码允许重复, 不用编码作 key) */
  interface GoodsRow extends OrderGoodsItem {
    key: number;
    /** 小计(分) = 单价 × 数量 */
    subtotal: number;
  }

  /** 商品明细表格列 */
  interface GoodsColumn {
    align?: 'right';
    dataIndex?: string;
    key: string;
    title: string;
    width?: number;
  }

  /** 商品明细行(后端 Long 可能序列化为字符串, 计算前统一归一到数字) */
  const goodsRows = computed<GoodsRow[]>(() =>
    (order.value?.goodsDetail ?? []).map((item, index) => ({
      ...item,
      key: index,
      subtotal: (toAmount(item.unitPrice) ?? 0) * (toAmount(item.quantity) ?? 0),
    })),
  );

  /** 商品明细列 */
  const goodsColumns = computed<GoodsColumn[]>(() => [
    { dataIndex: 'goodsName', key: 'goodsName', title: $t('payment.order.detail.column.goodsName') },
    { dataIndex: 'goodsId', key: 'goodsId', title: $t('payment.order.detail.column.goodsId'), width: 180 },
    {
      align: 'right',
      dataIndex: 'unitPrice',
      key: 'unitPrice',
      title: $t('payment.order.detail.column.unitPrice'),
      width: 120,
    },
    {
      align: 'right',
      dataIndex: 'quantity',
      key: 'quantity',
      title: $t('payment.order.detail.column.quantity'),
      width: 90,
    },
    {
      align: 'right',
      dataIndex: 'subtotal',
      key: 'subtotal',
      title: $t('payment.order.detail.column.subtotal'),
      width: 130,
    },
  ]);

  /** 商品件数合计 */
  const goodsCount = computed(() => goodsRows.value.reduce((sum, row) => sum + (toAmount(row.quantity) ?? 0), 0));

  /** 商品金额合计(分) */
  const goodsAmount = computed(() => goodsRows.value.reduce((sum, row) => sum + row.subtotal, 0));
</script>

<template>
  <div>
    <DetailSection v-if="hasVisibleItem(businessItems)" :title="$t('payment.order.detail.section.business')">
      <DescGrid :items="businessItems" />
    </DetailSection>
    <DetailSection
      v-if="goodsRows.length > 0"
      :hint="$t('payment.order.detail.goodsSummary', { amount: formatMoney(goodsAmount), count: goodsCount })"
      :title="$t('payment.order.detail.section.goodsDetail')"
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
            <span class="font-mono">{{ formatMoney((record as GoodsRow).unitPrice) }}</span>
          </template>
          <template v-else-if="column.key === 'quantity'">
            <span class="font-mono">{{ (record as GoodsRow).quantity ?? '-' }}</span>
          </template>
          <template v-else-if="column.key === 'subtotal'">
            <span class="font-mono font-medium">{{ formatMoney((record as GoodsRow).subtotal) }}</span>
          </template>
        </template>
      </a-table>
    </DetailSection>
    <DetailSection v-if="hasVisibleItem(payParamItems)" :title="$t('payment.order.detail.section.payParam')">
      <DescGrid :items="payParamItems" />
    </DetailSection>
    <DetailSection v-if="hasVisibleItem(notifyItems)" :title="$t('payment.order.detail.section.notifyReturn')">
      <DescGrid :items="notifyItems" />
    </DetailSection>
    <DetailSection v-if="hasVisibleItem(channelItems)" :title="$t('payment.order.detail.section.channelReceipt')">
      <DescGrid :items="channelItems" />
    </DetailSection>
  </div>
</template>
