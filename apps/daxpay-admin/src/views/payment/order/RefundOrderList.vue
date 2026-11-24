<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type { LabelValue } from '#/types/web';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { REFUND_STATUS_TAG_COLOR, resolveTagColor } from '@daxpay/ui-biz/enums/payment';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { buildExportFileName, confirmExport } from '@daxpay/ui-biz/utils/export-download';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';

  import { MchAppInfoApi } from '#/api/payment/merchant/mch-app-info.api';
  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { RefundOrderApi, type RefundOrderQuery, type RefundOrderResult } from '#/api/payment/order/refund-order.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { productI18nMap, productNameMap } from '#/enums/payment';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  defineOptions({ name: 'RefundOrderList' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰等语言操作文案更长, 固定宽度会裁掉第 3 个按钮)
  const actionColumnWidth = useActionColumnWidth(200);
  const route = useRoute();
  const router = useRouter();

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  const queryForm = ref<RefundOrderQuery>({});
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
    await RefundOrderApi.exportExcel(queryForm.value, {
      fileName: buildExportFileName($t('payment.order.refund.title'), {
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

  const tableData = ref<RefundOrderResult[]>([]);

  const actionLoading = ref(false);

  // 退款状态（无 init）
  const statusOptions = computed(() =>
    ['progress', 'success', 'fail', 'close'].map((v) => ({
      label: $t(`payment.order.refund.status.${v}`),
      value: v,
    })),
  );

  // 交易类型（原支付形态）
  const tradeTypeOptions = computed(() =>
    ['normal', 'gateway'].map((v) => ({
      label: $t(`payment.order.tradeType.${v}`),
      value: v,
    })),
  );

  // 支付产品
  const productOptions = computed(() =>
    Object.keys(productNameMap).map((code) => ({
      label: productLabel(code),
      value: code,
    })),
  );

  // 应用下拉(级联: 跟随商户)
  const appOptions = ref<LabelValue[]>([]);

  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'refundNo',
      name: $t('payment.order.field.refundNo'),
      placeholder: $t('payment.order.placeholder.refundNo'),
    },
    {
      type: 'string',
      field: 'tradeNo',
      // 资金交易号
      name: $t('payment.order.field.tradeNo'),
      placeholder: $t('payment.order.placeholder.tradeNo'),
    },
    {
      // 商户
      type: 'merchant',
      field: 'mchNo',
      name: $t('payment.order.field.merchant'),
    },
    {
      type: 'list',
      field: 'appId',
      name: $t('payment.order.field.appId'),
      selectList: appOptions.value,
    },
    {
      type: 'string',
      field: 'bizOrderNo',
      name: $t('payment.order.field.bizOrderNo'),
      placeholder: $t('payment.order.placeholder.bizOrderNo'),
    },
    {
      type: 'list',
      field: 'status',
      // 退款状态
      name: $t('payment.order.refund.statusLabel'),
      selectList: statusOptions.value,
    },
    {
      type: 'list',
      field: 'tradeType',
      // 交易类型
      name: $t('payment.order.field.tradeType'),
      selectList: tradeTypeOptions.value,
    },
    {
      type: 'list',
      field: 'product',
      // 支付产品
      name: $t('payment.order.field.product'),
      selectList: productOptions.value,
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
    return RefundOrderApi.page({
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
    return resolveTagColor(REFUND_STATUS_TAG_COLOR, status);
  }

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

  function tradeTypeLabel(code?: string): string {
    if (!code) return '-';
    const text = $t(`payment.order.tradeType.${code}`);
    return text && text !== `payment.order.tradeType.${code}` ? text : code;
  }

  /**
   * 查看详情(跳转退款详情页)
   */
  function handleView(row: RefundOrderResult) {
    router.push({ path: '/trade/refund-order/detail', query: { id: row.id } });
  }

  function handleSync(row: RefundOrderResult) {
    confirm({
      title: $t('payment.order.action.syncConfirmTitle'),
      content: $t('payment.order.action.syncConfirmContent'),
      onOk() {
        actionLoading.value = true;
        return RefundOrderApi.sync(row.id!)
          .then(() => {
            message.success($t('payment.order.action.syncSuccess'));
            queryPage();
          })
          .finally(() => {
            actionLoading.value = false;
          });
      },
    });
  }

  // 判断是否为超7天未确认的PROGRESS退款单(可手动关闭)
  function isStaleProgress(row: RefundOrderResult): boolean {
    if (row.status !== 'progress') return false;
    if (!row.createTime) return false;
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return new Date(row.createTime).getTime() < sevenDaysAgo;
  }

  function handleManualClose(row: RefundOrderResult) {
    confirm({
      title: $t('payment.order.action.manualCloseConfirmTitle'),
      content: $t('payment.order.action.manualCloseConfirmContent'),
      okType: 'danger',
      okText: $t('payment.order.action.manualClose'),
      onOk() {
        actionLoading.value = true;
        return RefundOrderApi.manualClose(row.id!)
          .then(() => {
            message.success($t('payment.order.action.manualCloseSuccess'));
            queryPage();
          })
          .finally(() => {
            actionLoading.value = false;
          });
      },
    });
  }

  // 商户变更: 清空应用, 重载应用下拉
  watch(
    () => queryForm.value.mchNo,
    (mchNo) => {
      queryForm.value.appId = undefined;
      appOptions.value = [];
      if (!mchNo) return;
      MchAppInfoApi.enableList(mchNo, true).then(({ data }) => {
        appOptions.value =
          data?.map((item) => ({
            label: item.appName ? `${item.appName} (${item.appId})` : (item.appId ?? ''),
            value: item.appId ?? '',
          })) ?? [];
      });
    },
  );

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // AI 助手「查看退款单」跳转: 按路由携带的退款号预填查询
    const routeRefundNo = route.query.refundNo;
    if (typeof routeRefundNo === 'string' && routeRefundNo) {
      queryForm.value.refundNo = routeRefundNo;
    }
    queryPage();
  });

  // AI 助手动作跳转补充: 同路由 query 变化时(keep-alive 复用组件不再走 onMounted)重新预填并查询
  watch(
    () => route.query.refundNo,
    (refundNo) => {
      if (typeof refundNo === 'string' && refundNo) {
        queryForm.value.refundNo = refundNo;
        pageConfig.value.currentPage = 1;
        queryPage();
      }
    },
  );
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
              <a-button v-if="hasPermission(PermCodes.Trade.Refund.EXPORT)" :loading="exporting" @click="handleExport">
                {{ $t('payment.order.action.export') }}
              </a-button>
            </a-space>
          </template>
        </vxe-toolbar>
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <vxe-column field="refundNo" :title="$t('payment.order.field.refundNo')" :min-width="200" show-overflow />
          <vxe-column field="tradeNo" :title="$t('payment.order.field.tradeNo')" :min-width="200" show-overflow />
          <vxe-column field="bizOrderNo" :title="$t('payment.order.field.bizOrderNo')" :min-width="180" show-overflow />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="100" align="right">
            <template #default="{ row }">
              {{ formatAmount(row.amount) }}
            </template>
          </vxe-column>
          <vxe-column field="status" :title="$t('payment.order.refund.statusLabel')" :min-width="100" align="center">
            <template #default="{ row }">
              <a-tag :color="statusColor(row.status)">
                {{ $t(`payment.order.refund.status.${row.status}`) }}
              </a-tag>
            </template>
          </vxe-column>
          <vxe-column field="tradeType" :title="$t('payment.order.field.tradeType')" :min-width="110">
            <template #default="{ row }">{{ tradeTypeLabel(row.tradeType) }}</template>
          </vxe-column>
          <vxe-column field="product" :title="$t('payment.order.field.product')" :min-width="140" show-overflow>
            <template #default="{ row }">{{ productLabel(row.product) }}</template>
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
                <!-- 同步仅退款中(progress)可点, 终态向通道拉取无实际意义 -->
                <a-button
                  v-if="row.status === 'progress' && hasPermission(PermCodes.Trade.Refund.MANAGE)"
                  type="link"
                  size="small"
                  :loading="actionLoading"
                  @click="handleSync(row)"
                >
                  {{ $t('payment.order.action.sync') }}
                </a-button>
                <!-- 手动关闭: 仅停滞的退款中订单可操作, 单项直出(不套「更多」下拉) -->
                <a-button
                  v-if="isStaleProgress(row) && hasPermission(PermCodes.Trade.Refund.MANAGE)"
                  type="link"
                  size="small"
                  danger
                  @click="handleManualClose(row)"
                >
                  {{ $t('payment.order.action.manualClose') }}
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
