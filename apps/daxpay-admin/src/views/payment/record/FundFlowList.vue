<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type { DescItem } from '#/components/detail';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { currencyLabel } from '@daxpay/ui-biz/utils/currency';
  import { buildExportFileName, confirmExport } from '@daxpay/ui-biz/utils/export-download';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';
  import dayjs from 'dayjs';

  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { FundFlowApi, type FundFlowQuery, type FundFlowResult } from '#/api/payment/record/fund-flow.api';
  import { DescGrid, DetailSection, hasVisibleItem } from '#/components/detail';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useOrderLabels } from '#/views/payment/order/composables/useOrderLabels';

  defineOptions({ name: 'FundFlowList' });

  const { hasPermission } = usePermission();
  const { message } = useMessage();
  const { channelLabel, providerLabel } = useOrderLabels();

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const queryForm = ref<FundFlowQuery>({});
  // 导出中标记(服务端为内存生成, 期间禁用按钮防重复提交)
  const exporting = ref(false);

  // 导出当前查询条件下的数据(时间列由后端按当前用户时区格式化)
  async function handleExport() {
    // 后端约束: 时间范围必填且跨度上限 90 天, 先在前端同口径拦截, 避免发无效请求
    const { createTimeEnd, createTimeStart } = queryForm.value;
    if (!createTimeStart || !createTimeEnd) {
      message.warning($t('payment.record.fundFlow.action.timeRangeRequired'));
      return;
    }
    if (dayjs(createTimeEnd).isBefore(dayjs(createTimeStart))) {
      message.warning($t('payment.record.fundFlow.action.timeRangeInvalid'));
      return;
    }
    if (dayjs(createTimeEnd).diff(dayjs(createTimeStart), 'day') > 90) {
      message.warning($t('payment.record.fundFlow.action.timeRangeTooLong'));
      return;
    }
    // 重操作, 先二次确认并复核当前条件的数据量
    if (!(await confirmExport(pageConfig.value.total))) {
      return;
    }
    exporting.value = true;
    // 失败提示已由 downloadExportFile 统一弹出, 此处只复位按钮状态
    await FundFlowApi.exportExcel(queryForm.value, {
      fileName: buildExportFileName($t('payment.record.fundFlow.title'), {
        start: queryForm.value.createTimeStart,
        end: queryForm.value.createTimeEnd,
      }),
      failedText: $t('payment.record.fundFlow.action.exportFailed'),
    }).finally(() => {
      exporting.value = false;
    });
  }

  const pageConfig = ref({ currentPage: 1, pageSize: 10, total: 0 });
  const tableData = ref<FundFlowResult[]>([]);

  const drawerVisible = ref(false);
  const detail = ref<FundFlowResult>({});

  // 流水类型选项(前端枚举)
  const flowTypeOptions = computed(() => [
    // 收款
    { label: $t('payment.record.fundFlow.typePay'), value: 'pay' },
    // 退款
    { label: $t('payment.record.fundFlow.typeRefund'), value: 'refund' },
  ]);

  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'date_time_range',
      field: 'createTime',
      // 创建时间(导出为必填条件, 跨度上限 90 天)
      name: $t('payment.record.fundFlow.field.createTime'),
      startField: 'createTimeStart',
      endField: 'createTimeEnd',
    },
    {
      type: 'string',
      field: 'tradeNo',
      // 资金交易号
      name: $t('payment.order.field.tradeNo'),
      placeholder: $t('payment.order.placeholder.tradeNo'),
    },
    {
      type: 'string',
      field: 'bizOrderNo',
      // 商户订单号
      name: $t('payment.order.field.bizOrderNo'),
      placeholder: $t('payment.order.placeholder.bizOrderNo'),
    },
    {
      type: 'string',
      field: 'refundNo',
      // 退款单号
      name: $t('payment.order.field.refundNo'),
      placeholder: $t('payment.order.placeholder.refundNo'),
    },
    {
      type: 'list',
      field: 'flowType',
      // 流水类型
      name: $t('payment.record.fundFlow.flowType'),
      selectList: flowTypeOptions.value,
    },
    {
      type: 'string',
      field: 'outOrderNo',
      // 通道订单号
      name: $t('payment.order.field.outOrderNo'),
    },
    {
      type: 'merchant',
      field: 'mchNo',
      name: $t('payment.order.field.merchant'),
    },
  ]);

  function flowTypeLabel(type?: string) {
    if (type === 'pay') return $t('payment.record.fundFlow.typePay');
    if (type === 'refund') return $t('payment.record.fundFlow.typeRefund');
    return type || '-';
  }

  // 详情分组字段(单号/编码类可复制, 空值项由 DescGrid 自动过滤)
  // 交易信息: 原支付交易号 / 退款号(仅退款流水) / 商户订单号 / 订单标题
  const tradeItems = computed<DescItem[]>(() => [
    {
      label: $t('payment.order.field.tradeNo'),
      value: detail.value.tradeNo,
      mono: true,
      copyable: true,
    },
    {
      label: $t('payment.order.field.refundNo'),
      value: detail.value.refundNo,
      mono: true,
      copyable: true,
    },
    {
      label: $t('payment.order.field.bizOrderNo'),
      value: detail.value.bizOrderNo,
      mono: true,
      copyable: true,
    },
    {
      label: $t('payment.order.field.title'),
      value: detail.value.title,
    },
  ]);

  // 通道信息: 通道/渠道编码翻译后展示, 通道商户号与通道交易号保留可复制原值
  const channelItems = computed<DescItem[]>(() => [
    {
      label: $t('payment.order.field.channel'),
      value: channelLabel(detail.value.channel),
    },
    {
      label: $t('payment.order.field.provider'),
      value: providerLabel(detail.value.provider),
    },
    {
      label: $t('payment.order.field.channelMchNo'),
      value: detail.value.channelMchNo,
      mono: true,
      copyable: true,
    },
    {
      label: $t('payment.order.field.outOrderNo'),
      value: detail.value.outOrderNo,
      mono: true,
      copyable: true,
    },
  ]);

  // 归属信息: 商户(名称 + 商户号) / 应用编号 / 币种
  const ownerItems = computed<DescItem[]>(() => {
    const { mchName, mchNo } = detail.value;
    return [
      {
        label: $t('payment.order.field.merchant'),
        value: mchName ? `${mchName} (${mchNo ?? '-'})` : mchNo,
      },
      {
        label: $t('payment.record.fundFlow.appId'),
        value: detail.value.appId,
        mono: true,
        copyable: true,
      },
      {
        label: $t('payment.order.field.currency'),
        value: currencyLabel(detail.value.currency),
      },
    ];
  });

  async function queryPage() {
    loading.value = true;
    try {
      const { data } = await FundFlowApi.page({
        ...queryForm.value,
        current: pageConfig.value.currentPage,
        size: pageConfig.value.pageSize,
      });
      tableData.value = data?.records || [];
      pageConfig.value.total = Number(data?.total || 0);
    } finally {
      loading.value = false;
    }
  }

  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  async function handleView(row: FundFlowResult) {
    drawerVisible.value = true;
    detail.value = row;
    if (row.id) {
      const { data } = await FundFlowApi.getById(row.id);
      if (data) {
        detail.value = data;
      }
    }
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    queryPage();
  });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <BQuery
        :fields="queryFields"
        :merchant-loader="merchantOptionLoader"
        :query-params="queryForm"
        @query="queryPage"
        @reset="resetQuery"
      />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <a-button
                v-if="hasPermission(PermCodes.Trade.FundFlow.EXPORT)"
                :loading="exporting"
                @click="handleExport"
              >
                {{ $t('payment.record.fundFlow.action.export') }}
              </a-button>
            </a-space>
          </template>
        </vxe-toolbar>
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <vxe-column field="tradeNo" :title="$t('payment.order.field.tradeNo')" :min-width="200" show-overflow />
          <vxe-column field="flowType" :title="$t('payment.record.fundFlow.flowType')" :min-width="100" align="center">
            <template #default="{ row }">
              <a-tag :color="row.flowType === 'pay' ? 'success' : 'warning'">
                {{ flowTypeLabel(row.flowType) }}
              </a-tag>
            </template>
          </vxe-column>
          <vxe-column field="bizOrderNo" :title="$t('payment.order.field.bizOrderNo')" :min-width="170" show-overflow />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="110" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
          </vxe-column>
          <vxe-column field="title" :title="$t('payment.order.field.title')" :min-width="150" show-overflow />
          <vxe-column field="mchName" :title="$t('payment.order.field.merchant')" :min-width="140">
            <template #default="{ row }">
              <NameNoCell :name="row.mchName" :no="row.mchNo" />
            </template>
          </vxe-column>
          <vxe-column field="outOrderNo" :title="$t('payment.order.field.outOrderNo')" :min-width="190" show-overflow />
          <vxe-column
            field="finishTime"
            :title="$t('payment.record.fundFlow.finishTime')"
            :min-width="170"
            formatter="formatDateTime"
          />
          <vxe-column fixed="right" :width="100" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-button type="link" size="small" @click="handleView(row)">
                {{ $t('common.view') }}
              </a-button>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pageConfig.currentPage"
          :page-size="pageConfig.pageSize"
          :total="pageConfig.total"
          @page-change="
            ({ currentPage, pageSize }) => {
              pageConfig.currentPage = currentPage;
              pageConfig.pageSize = pageSize;
              queryPage();
            }
          "
        />
      </a-card>
    </div>

    <a-drawer
      v-model:open="drawerVisible"
      :title="$t('payment.record.fundFlow.detail')"
      :default-size="720"
      destroy-on-hidden
    >
      <!-- 头部: 流水类型 + 金额(退款红色调) + 币种 + 资金完成时间 -->
      <div class="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <a-tag :color="detail.flowType === 'pay' ? 'success' : 'warning'">
          {{ flowTypeLabel(detail.flowType) }}
        </a-tag>
        <span
          class="text-2xl font-bold"
          :class="detail.flowType === 'refund' ? 'text-red-600 dark:text-red-400' : 'text-foreground'"
        >
          {{ formatAmount(detail.amount) }}
        </span>
        <span class="text-xs text-muted-foreground">{{ currencyLabel(detail.currency) }}</span>
        <span class="text-xs text-muted-foreground">
          {{ $t('payment.record.fundFlow.finishTime') }} · {{ formatDateTime(detail.finishTime) || '-' }}
        </span>
      </div>

      <DetailSection v-if="hasVisibleItem(tradeItems)" :title="$t('payment.record.fundFlow.section.trade')">
        <DescGrid :columns="2" :items="tradeItems" />
      </DetailSection>
      <DetailSection v-if="hasVisibleItem(channelItems)" :title="$t('payment.record.fundFlow.section.channel')">
        <DescGrid :columns="2" :items="channelItems" />
      </DetailSection>
      <DetailSection v-if="hasVisibleItem(ownerItems)" :title="$t('payment.record.fundFlow.section.owner')">
        <DescGrid :columns="2" :items="ownerItems" />
      </DetailSection>
    </a-drawer>
  </div>
</template>
