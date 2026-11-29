<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { BIZ_STATUS_TAG_COLOR, resolveTagColor } from '@daxpay/ui-biz/enums/payment';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { buildExportFileName, confirmExport } from '@daxpay/ui-biz/utils/export-download';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';

  import { appOptionLoader } from '#/api/payment/merchant/mch-app-info.api';
  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { OrderCloseApi } from '#/api/payment/order/close.api';
  import {
    GatewayOrderApi,
    type GatewayOrderQuery,
    type GatewayOrderResult,
  } from '#/api/payment/order/gateway-order.api';
  import { APP, BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { productI18nMap, productNameMap } from '#/enums/payment';
  import { usePermission } from '#/hooks/usePermission';

  import { useTradeActions } from './composables/useTradeActions';

  defineOptions({ name: 'GatewayOrderList' });

  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(160);

  const loading = ref(false);
  const route = useRoute();
  const router = useRouter();
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  const queryForm = ref<GatewayOrderQuery>({});
  // 导出中标记(服务端为内存生成, 期间禁用按钮防重复提交)
  const exporting = ref(false);

  // 导出当前查询条件下的数据(时间列由后端按当前用户时区格式化)
  async function handleExport() {
    // 重操作, 先二次确认并复核当前条件的数据量
    if (!(await confirmExport(pageConfig.value.total))) {
      return;
    }
    exporting.value = true;
    // 失败提示已由 downloadExportFile 统一弹出, 此处只复位按钮状态
    await GatewayOrderApi.exportExcel(queryForm.value, {
      fileName: buildExportFileName($t('payment.order.gateway.title'), {
        start: queryForm.value.createTimeStart,
        end: queryForm.value.createTimeEnd,
      }),
      failedText: $t('payment.order.action.exportFailed'),
    }).finally(() => {
      exporting.value = false;
    });
  }

  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  const tableData = ref<GatewayOrderResult[]>([]);

  // 网关业务状态
  const statusOptions = computed(() =>
    ['wait_pay', 'paying', 'paid', 'failed', 'closed', 'expired'].map((v) => ({
      label: $t(`payment.order.bizStatus.${v}`),
      value: v,
    })),
  );

  const gatewayTypeOptions = computed(() =>
    ['cashier', 'aggregate'].map((v) => ({
      label: $t(`payment.order.gatewayType.${v}`),
      value: v,
    })),
  );

  // 支付产品下拉
  const productOptions = computed(() =>
    Object.keys(productNameMap).map((code) => ({
      label: productLabel(code),
      value: code,
    })),
  );

  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'orderNo',
      name: $t('payment.order.field.orderNo'),
      placeholder: $t('payment.order.placeholder.orderNo'),
    },
    {
      type: 'string',
      field: 'bizOrderNo',
      name: $t('payment.order.field.bizOrderNo'),
      placeholder: $t('payment.order.placeholder.bizOrderNo'),
    },
    {
      // 商户
      type: 'merchant',
      field: 'mchNo',
      name: $t('payment.order.field.merchant'),
    },
    {
      type: APP,
      field: 'appId',
      name: $t('payment.order.field.app'),
      appMchNo: queryForm.value.mchNo,
      disabled: !queryForm.value.mchNo,
    },
    {
      type: 'list',
      field: 'status',
      name: $t('payment.order.field.bizStatus'),
      selectList: statusOptions.value,
    },
    {
      type: 'list',
      field: 'gatewayType',
      // 网关类型
      name: $t('payment.order.field.gatewayType'),
      selectList: gatewayTypeOptions.value,
    },
    {
      type: 'list',
      field: 'product',
      // 支付产品
      name: $t('payment.order.field.product'),
      selectList: productOptions.value,
    },
    {
      type: 'string',
      field: 'capability',
      // 支付能力
      name: $t('payment.order.field.capability'),
    },
    {
      type: 'date_time_range',
      field: 'createTime',
      name: $t('payment.order.field.createTime'),
      startField: 'createTimeStart',
      endField: 'createTimeEnd',
    },
  ]);

  function queryPage() {
    loading.value = true;
    return GatewayOrderApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      ...queryForm.value,
    })
      .then((res) => {
        tableData.value = res.data?.records || [];
        pageConfig.value.total = Number(res.data?.total) || 0;
        loading.value = false;
      })
      .catch(() => {
        loading.value = false;
      });
  }

  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  function handlePageChange({ currentPage, pageSize }: { currentPage: number; pageSize: number }) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  function statusColor(status?: string): string {
    return resolveTagColor(BIZ_STATUS_TAG_COLOR, status);
  }

  // 异常单类型 → 词条(类型码由后端下发, 文案随语言切换)
  const ABNORMAL_TYPE_KEY: Record<string, string> = {
    close_paid: 'payment.order.abnormalOrder.typeClosePaid',
    fail_paid: 'payment.order.abnormalOrder.typeFailPaid',
    cancel_paid: 'payment.order.abnormalOrder.typeCancelPaid',
    amount_mismatch: 'payment.order.abnormalOrder.typeAmountMismatch',
    success_conflict: 'payment.order.abnormalOrder.typeSuccessConflict',
  };

  /**
   * 异常单类型展示名(未知类型原样展示)
   */
  function abnormalTypeLabel(code?: string) {
    const key = code ? ABNORMAL_TYPE_KEY[code] : undefined;
    return key ? $t(key) : code || '-';
  }

  /**
   * 支付产品展示名
   */
  function productLabel(code?: string): string {
    if (!code) return '-';
    const i18nKey = productI18nMap[code];
    if (i18nKey) {
      const text = $t(i18nKey);
      if (text && text !== i18nKey) {
        return text;
      }
    }
    return productNameMap[code] || code;
  }

  /**
   * 支付能力展示名
   */
  function capabilityLabel(code?: string): string {
    if (!code) return '-';
    const i18nKey = `payment.merchant.cashier.cashier.capabilities.${code}`;
    const text = $t(i18nKey);
    return text && text !== i18nKey ? text : code;
  }

  /**
   * 查看详情(跳转支付详情页, 网关支付订单)
   */
  function handleView(row: GatewayOrderResult) {
    router.push({ path: '/trade/pay-order/gateway/detail', query: { id: row.id, type: 'gateway' } });
  }

  // 交易操作(关闭)
  const { handleClose } = useTradeActions({
    closeFn: (row) => OrderCloseApi.close(row.id!, 'gateway'),
    onSuccess: queryPage,
  });

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 支付订单列表「订单明细」下钻: 按路由携带的业务单号预填查询
    const routeBizOrderNo = route.query.bizOrderNo;
    if (typeof routeBizOrderNo === 'string' && routeBizOrderNo) {
      queryForm.value.bizOrderNo = routeBizOrderNo;
    }
    queryPage();
  });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <BQuery
        :app-loader="appOptionLoader"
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
                v-if="hasPermission(PermCodes.Trade.GatewayOrder.EXPORT)"
                :loading="exporting"
                @click="handleExport"
              >
                {{ $t('payment.order.action.export') }}
              </a-button>
            </a-space>
          </template>
        </vxe-toolbar>
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <vxe-column field="orderNo" :title="$t('payment.order.field.orderNo')" :min-width="200" show-overflow />
          <vxe-column field="bizOrderNo" :title="$t('payment.order.field.bizOrderNo')" :min-width="180" show-overflow />
          <vxe-column field="gatewayType" :title="$t('payment.order.field.gatewayType')" :min-width="100">
            <template #default="{ row }">
              {{ row.gatewayType ? $t(`payment.order.gatewayType.${row.gatewayType}`) : '-' }}
            </template>
          </vxe-column>
          <vxe-column field="title" :title="$t('payment.order.field.title')" :min-width="140" show-overflow />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="100" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
          </vxe-column>
          <vxe-column field="status" :title="$t('payment.order.field.bizStatus')" :min-width="140" align="center">
            <template #default="{ row }">
              <span style="display: inline-flex; align-items: center; gap: 4px">
                <a-tag :color="statusColor(row.status)">
                  {{ $t(`payment.order.bizStatus.${row.status}`) }}
                </a-tag>
                <a-tooltip v-if="row.abnormalFlag" :title="abnormalTypeLabel(row.abnormalType)">
                  <a-tag color="red">{{ $t('payment.order.abnormalOrder.listTag') }}</a-tag>
                </a-tooltip>
              </span>
            </template>
          </vxe-column>
          <vxe-column field="product" :title="$t('payment.order.field.product')" :min-width="140" show-overflow>
            <template #default="{ row }">{{ productLabel(row.product) }}</template>
          </vxe-column>
          <vxe-column field="capability" :title="$t('payment.order.field.capability')" :min-width="140" show-overflow>
            <template #default="{ row }">{{ capabilityLabel(row.capability) }}</template>
          </vxe-column>
          <vxe-column field="mchName" :title="$t('payment.order.field.merchant')" :min-width="160">
            <template #default="{ row }">
              <NameNoCell :name="row.mchName" :no="row.mchNo" />
            </template>
          </vxe-column>
          <vxe-column
            field="createTime"
            :title="$t('payment.order.field.createTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <vxe-column :title="$t('common.operation')" :width="actionColumnWidth" fixed="right" :show-overflow="false">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <a-button type="link" size="small" @click="handleView(row)">
                  {{ $t('common.view') }}
                </a-button>
                <!-- 关闭(待支付/支付中 + 管理权限) -->
                <a-button
                  v-if="
                    hasPermission(PermCodes.Trade.Order.MANAGE) &&
                    (row.status === 'wait_pay' || row.status === 'paying')
                  "
                  type="link"
                  size="small"
                  danger
                  @click="handleClose(row)"
                >
                  {{ $t('payment.order.action.close') }}
                </a-button>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pageConfig.currentPage"
          :page-size="pageConfig.pageSize"
          :total="pageConfig.total"
          @page-change="handlePageChange"
        />
      </a-card>
    </div>
  </div>
</template>
