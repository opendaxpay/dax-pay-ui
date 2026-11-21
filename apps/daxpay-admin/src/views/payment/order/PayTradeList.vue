<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type { LabelValue } from '#/types/web';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { IconifyIcon } from '@vben-core/icons';

  import { NameNoCell } from '@daxpay/ui-biz/components/name-no-cell';
  import { ALLOC_PROGRESS_TAG_COLOR, FUND_STATUS_TAG_COLOR, resolveTagColor } from '@daxpay/ui-biz/enums/payment';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { buildExportFileName, confirmExport } from '@daxpay/ui-biz/utils/export-download';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';

  import { MchAppInfoApi } from '#/api/payment/merchant/mch-app-info.api';
  import { MerchantApi } from '#/api/payment/merchant/merchant.api';
  import { OrderCloseApi } from '#/api/payment/order/close.api';
  import { PayTradeApi, type PayTradeQuery, type PayTradeResult } from '#/api/payment/order/pay-trade.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';

  import AllocDrawer from './components/AllocDrawer.vue';
  import RefundModal from './components/RefundModal.vue';
  import { useOrderLabels } from './composables/useOrderLabels';
  import { useTradeActions } from './composables/useTradeActions';

  defineOptions({ name: 'PayTradeList' });

  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(140);
  const router = useRouter();
  const route = useRoute();

  // 订单详情编码字段展示名(支付通道/支付方式/支付渠道/支付产品)
  const { channelLabel, methodLabel, providerLabel, productLabel } = useOrderLabels();

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  // 查询条件
  const queryForm = ref<PayTradeQuery>({});
  // 导出中标记(服务端为内存生成, 期间禁用按钮防重复提交)
  const exporting = ref(false);

  // 退款弹窗/分账抽屉共用的订单详情获取(须在脚本侧声明: vue-tsc 3.3.12 对模板 v-bind 内联箭头里访问导入对象会误插 .value)
  function fetchTradeDetail(id: string) {
    return PayTradeApi.getById(id).then((res) => res.data);
  }

  // 导出当前查询条件下的数据(时间列由后端按当前用户时区格式化)
  async function handleExport() {
    // 重操作, 先二次确认并复核当前条件的数据量
    if (!(await confirmExport(pageConfig.value.total))) {
      return;
    }
    exporting.value = true;
    // 失败提示已由 downloadExportFile 统一弹出, 此处只复位按钮状态
    await PayTradeApi.exportExcel(queryForm.value, {
      fileName: buildExportFileName($t('payment.order.trade.title'), {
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

  const tableData = ref<PayTradeResult[]>([]);

  // 详情抽屉
  const drawerVisible = ref(false);
  const drawerLoading = ref(false);
  const detail = ref<PayTradeResult>({});
  // 退款弹窗
  const refundModalRef = ref();
  // 发起分账抽屉
  const allocDrawerRef = ref();

  // 资金状态下拉（含 cancel）
  const statusOptions = computed(() =>
    ['init', 'processing', 'success', 'fail', 'close', 'cancel'].map((v) => ({
      label: $t(`payment.order.fundStatus.${v}`),
      value: v,
    })),
  );

  // 交易形态下拉（与 PayTradeTypeEnum 已落地形态对齐）
  const tradeTypeOptions = computed(() =>
    ['normal', 'gateway'].map((v) => ({
      label: $t(`payment.order.tradeType.${v}`),
      value: v,
    })),
  );

  // 分账状态下拉(仅分账订单有值, null 非分账单不参与筛选)
  const allocStatusOptions = computed(() =>
    ['none', 'unsupported', 'processing', 'done'].map((v) => ({
      label: $t(`payment.order.allocStatus.${v}`),
      value: v,
    })),
  );

  // 商户下拉
  const mchNoOptions = ref<LabelValue[]>([]);
  // 应用下拉(级联: 跟随商户)
  const appOptions = ref<LabelValue[]>([]);

  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'tradeNo',
      name: $t('payment.order.field.tradeNo'),
      placeholder: $t('payment.order.placeholder.tradeNo'),
    },
    {
      type: 'string',
      field: 'outOrderNo',
      name: $t('payment.order.field.outOrderNo'),
      placeholder: $t('payment.order.placeholder.outOrderNo'),
    },
    {
      type: 'list',
      field: 'mchNo',
      name: $t('payment.order.field.merchant'),
      selectList: mchNoOptions.value,
    },
    {
      type: 'list',
      field: 'appId',
      name: $t('payment.order.field.appId'),
      selectList: appOptions.value,
    },
    {
      type: 'list',
      field: 'status',
      name: $t('payment.order.field.fundStatus'),
      selectList: statusOptions.value,
    },
    {
      type: 'list',
      field: 'tradeType',
      name: $t('payment.order.field.tradeType'),
      selectList: tradeTypeOptions.value,
    },
    {
      type: 'list',
      field: 'allocStatus',
      name: $t('payment.order.field.allocStatus'),
      selectList: allocStatusOptions.value,
    },
    {
      type: 'string',
      field: 'channelMchNo',
      name: $t('payment.order.field.channelMchNo'),
    },
    {
      type: 'date_time_range',
      field: 'createTime',
      name: $t('payment.order.field.createTime'),
      startField: 'createTimeStart',
      endField: 'createTimeEnd',
    },
    {
      type: 'number_range',
      field: 'amount',
      name: $t('payment.order.field.amountRange'),
      startField: 'amountMin',
      endField: 'amountMax',
      precision: 0,
      placeholder: [$t('payment.order.placeholder.amountMin'), $t('payment.order.placeholder.amountMax')],
    },
  ]);

  /**
   * 分页查询
   */
  function queryPage() {
    loading.value = true;
    return PayTradeApi.page({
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

  /**
   * 资金状态颜色
   */
  function statusColor(status?: string): string {
    return resolveTagColor(FUND_STATUS_TAG_COLOR, status);
  }

  /**
   * 分账状态颜色
   */
  function allocStatusColor(status?: string): string {
    return resolveTagColor(ALLOC_PROGRESS_TAG_COLOR, status);
  }

  /**
   * 查看详情
   */
  async function handleView(row: PayTradeResult) {
    drawerVisible.value = true;
    drawerLoading.value = true;
    try {
      const { data } = await PayTradeApi.getById(row.id!);
      detail.value = data || {};
    } finally {
      drawerLoading.value = false;
    }
  }

  // 交易操作(同步/关闭)
  const { handleSync, handleClose } = useTradeActions({
    syncFn: (id) => PayTradeApi.sync(id),
    closeFn: (row) => OrderCloseApi.close(row.containerId!, row.tradeType!),
    onSuccess: queryPage,
  });

  /**
   * 下钻订单明细(普通/网关分表视角, 按业务单号预填查询)
   */
  function handleOrderDetail(row: PayTradeResult) {
    const path = row.tradeType === 'gateway' ? '/trade/pay-order/gateway' : '/trade/pay-order/normal';
    router.push({ path, query: { bizOrderNo: row.bizOrderNo } });
  }

  /**
   * 更多操作菜单(订单明细/退款/分账/关闭/同步, 按资金状态与权限动态生成)
   */
  function getActionMenu(row: PayTradeResult): MenuProps {
    // 订单明细(分表视角, 恒可用)恒为首项
    const items: { danger?: boolean; key: string; label: string }[] = [
      { key: 'order-detail', label: $t('payment.order.action.orderDetail') },
    ];
    // 关闭/同步走订单管理权限(后端 close/sync 接口挂 trade:order:manage)
    const canManage = hasPermission(PermCodes.Trade.Order.MANAGE);
    const canRefund = hasPermission(PermCodes.Trade.Refund.MANAGE);
    const canAlloc = hasPermission(PermCodes.Trade.Alloc.MANAGE);
    const isTerminal = ['cancel', 'close', 'fail'].includes(row.status ?? '');
    // 退款(资金成功 + 有可退余额 + 退款权限)
    if (canRefund && row.status === 'success' && (row.refundableBalance ?? 0) > 0) {
      items.push({ key: 'refund', label: $t('payment.order.action.refund'), danger: true });
    }
    // 发起分账(资金成功 + 未分账, 普通支付与网关支付均可)
    if (canAlloc && row.status === 'success' && row.allocStatus === 'none') {
      items.push({ key: 'alloc', label: $t('payment.order.action.alloc') });
    }
    // 关闭(待支付: init/processing)
    if (canManage && ['init', 'processing'].includes(row.status ?? '')) {
      items.push({ key: 'close', label: $t('payment.order.action.close'), danger: true });
    }
    // 同步(非终态)
    if (canManage && !isTerminal) {
      items.push({ key: 'sync', label: $t('payment.order.action.sync') });
    }
    return {
      items,
      onClick: ({ key }: { key: string }) => {
        switch (key) {
          case 'alloc': {
            allocDrawerRef.value?.open(row);
            break;
          }
          case 'close': {
            handleClose(row);
            break;
          }
          case 'order-detail': {
            handleOrderDetail(row);
            break;
          }
          case 'refund': {
            refundModalRef.value?.open(row);
            break;
          }
          case 'sync': {
            handleSync(row.id!);
            break;
          }
        }
      },
    };
  }

  function handleDrawerClose() {
    drawerVisible.value = false;
    detail.value = {};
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
    MerchantApi.dropdown(true, true).then(({ data }) => {
      mchNoOptions.value = data ?? [];
    });
    // AI 助手「查看交易」跳转: 按路由携带的交易号预填查询
    const routeTradeNo = route.query.tradeNo;
    if (typeof routeTradeNo === 'string' && routeTradeNo) {
      queryForm.value.tradeNo = routeTradeNo;
    }
    queryPage();
  });

  // AI 助手动作跳转补充: 同路由 query 变化时(keep-alive 复用组件不再走 onMounted)重新预填并查询
  watch(
    () => route.query.tradeNo,
    (tradeNo) => {
      if (typeof tradeNo === 'string' && tradeNo) {
        queryForm.value.tradeNo = tradeNo;
        pageConfig.value.currentPage = 1;
        queryPage();
      }
    },
  );
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <BQuery :fields="queryFields" :query-params="queryForm" @query="queryPage" @reset="resetQuery" />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <a-button v-if="hasPermission(PermCodes.Trade.Fund.EXPORT)" :loading="exporting" @click="handleExport">
                {{ $t('payment.order.action.export') }}
              </a-button>
            </a-space>
          </template>
        </vxe-toolbar>
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <vxe-column field="tradeNo" :title="$t('payment.order.field.tradeNo')" :min-width="200" show-overflow />
          <vxe-column field="tradeType" :title="$t('payment.order.field.tradeType')" :min-width="100">
            <template #default="{ row }">
              {{ row.tradeType ? $t(`payment.order.tradeType.${row.tradeType}`) : '-' }}
            </template>
          </vxe-column>
          <vxe-column field="outOrderNo" :title="$t('payment.order.field.outOrderNo')" :min-width="180" show-overflow />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="100" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
          </vxe-column>
          <vxe-column
            field="postedAmount"
            :title="$t('payment.order.field.postedAmount')"
            :min-width="100"
            align="right"
          >
            <template #default="{ row }">{{ formatAmount(row.postedAmount) }}</template>
          </vxe-column>
          <vxe-column
            field="refundableBalance"
            :title="$t('payment.order.field.refundableBalance')"
            :min-width="100"
            align="right"
          >
            <template #default="{ row }">{{ formatAmount(row.refundableBalance) }}</template>
          </vxe-column>
          <vxe-column field="status" :title="$t('payment.order.field.fundStatus')" :min-width="100" align="center">
            <template #default="{ row }">
              <a-tag :color="statusColor(row.status)">
                {{ $t(`payment.order.fundStatus.${row.status}`) }}
              </a-tag>
            </template>
          </vxe-column>
          <!-- 分账状态(仅分账订单有值; unsupported=请求分账但产品不支持已降级) -->
          <vxe-column
            field="allocStatus"
            :title="$t('payment.order.field.allocStatus')"
            :min-width="100"
            align="center"
          >
            <template #default="{ row }">
              <a-tag v-if="row.allocStatus" :color="allocStatusColor(row.allocStatus)">
                {{ $t(`payment.order.allocStatus.${row.allocStatus}`) }}
              </a-tag>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <!-- 支付通道(接入通道, B端机构维度) -->
          <vxe-column field="channel" :title="$t('payment.order.field.channel')" :min-width="110">
            <template #default="{ row }">{{ channelLabel(row.channel) }}</template>
          </vxe-column>
          <!-- 支付渠道(付款钱包, C端维度) -->
          <vxe-column field="provider" :title="$t('payment.order.field.provider')" :min-width="100">
            <template #default="{ row }">{{ providerLabel(row.provider) }}</template>
          </vxe-column>
          <vxe-column
            field="channelMchNo"
            :title="$t('payment.order.field.channelMchNo')"
            :min-width="140"
            show-overflow
          />
          <vxe-column
            field="payTime"
            :title="$t('payment.order.field.payTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <!-- 商户: 名称(号)单行 -->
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
                <!-- 更多操作(同步/关闭, 按资金状态与权限动态生成) -->
                <a-dropdown v-if="getActionMenu(row).items?.length" :menu="getActionMenu(row)">
                  <a-button type="link" size="small">
                    {{ $t('common.more') }}
                    <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                  </a-button>
                </a-dropdown>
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

    <!-- 详情抽屉 -->
    <a-drawer
      v-model:open="drawerVisible"
      :title="$t('payment.order.trade.detail')"
      :default-size="900"
      @close="handleDrawerClose"
    >
      <a-spin :spinning="drawerLoading">
        <a-divider orientation="left" plain>{{ $t('payment.order.trade.detail') }}</a-divider>
        <a-descriptions :column="2" size="small" bordered>
          <a-descriptions-item :label="$t('payment.order.field.merchant')">
            <NameNoCell :name="detail.mchName" :no="detail.mchNo" />
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.tradeNo')">
            {{ detail.tradeNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.tradeType')">
            {{ detail.tradeType ? $t(`payment.order.tradeType.${detail.tradeType}`) : '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.outOrderNo')">
            {{ detail.outOrderNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.orderNo')">
            {{ detail.containerOrderNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.bizOrderNo')">
            {{ detail.bizOrderNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.title')">
            {{ detail.title || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.fundStatus')">
            <a-tag :color="statusColor(detail.status)">
              {{ detail.status ? $t(`payment.order.fundStatus.${detail.status}`) : '-' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.allocStatus')">
            <a-tag v-if="detail.allocStatus" :color="allocStatusColor(detail.allocStatus)">
              {{ $t(`payment.order.allocStatus.${detail.allocStatus}`) }}
            </a-tag>
            <span v-else>-</span>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.containerStatus')">
            {{ detail.containerStatus ? $t(`payment.order.bizStatus.${detail.containerStatus}`) : '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.amount')">
            {{ formatAmount(detail.amount) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.postedAmount')">
            {{ formatAmount(detail.postedAmount) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.refundableBalance')">
            {{ formatAmount(detail.refundableBalance) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.channel')">
            {{ channelLabel(detail.channel) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.method')">
            {{ methodLabel(detail.method) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.channelAppId')">
            {{ detail.channelAppId || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.product')">
            {{ productLabel(detail.product) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.provider')">
            {{ providerLabel(detail.provider) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.channelMchNo')">
            {{ detail.channelMchNo || '-' }}
          </a-descriptions-item>
        </a-descriptions>

        <a-divider orientation="left" plain>{{ $t('payment.order.field.transOrderNo') }}</a-divider>
        <a-descriptions :column="2" size="small" bordered>
          <a-descriptions-item :label="$t('payment.order.field.transOrderNo')">
            {{ detail.transOrderNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.relationOrderNo')">
            {{ detail.relationOrderNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.buyerId')">
            {{ detail.buyerId || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.openid')">
            {{ detail.openid || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.tradeProduct')">
            {{ detail.tradeProduct || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.tradeWay')">
            {{ detail.tradeWay || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.bankType')">
            {{ detail.bankType || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.source')">
            {{ detail.source || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.storeNo')">
            {{ detail.storeNo || '-' }}
          </a-descriptions-item>
        </a-descriptions>

        <a-divider orientation="left" plain>{{ $t('payment.order.field.createTime') }}</a-divider>
        <a-descriptions :column="2" size="small" bordered>
          <a-descriptions-item :label="$t('payment.order.field.createTime')">
            {{ formatDateTime(detail.createTime) || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.expiredTime')">
            {{ formatDateTime(detail.expiredTime) || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.payTime')">
            {{ formatDateTime(detail.payTime) || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.closeTime')">
            {{ formatDateTime(detail.closeTime) || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.errorMsg')" :span="2">
            {{ detail.errorMsg || '-' }}
          </a-descriptions-item>
        </a-descriptions>
      </a-spin>

      <template #footer>
        <a-button @click="handleDrawerClose">{{ $t('common.close') }}</a-button>
      </template>
    </a-drawer>

    <!-- 退款弹窗 -->
    <RefundModal ref="refundModalRef" :fetch-detail="fetchTradeDetail" @success="queryPage" />
    <!-- 发起分账抽屉 -->
    <AllocDrawer ref="allocDrawerRef" :fetch-detail="fetchTradeDetail" @success="queryPage" />
  </div>
</template>
