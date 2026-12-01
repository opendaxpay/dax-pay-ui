<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';

  import {
    AbnormalOrderApi,
    type AbnormalOrderQuery,
    type AbnormalOrderResult,
  } from '#/api/payment/order/abnormal-order.api';
  import { BQuery, type QueryField } from '#/components/query';

  import AbnormalOrderDetailDrawer from './AbnormalOrderDetailDrawer.vue';

  defineOptions({ name: 'AbnormalOrderList' });

  const route = useRoute();
  const router = useRouter();
  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const queryForm = ref<AbnormalOrderQuery>({});
  const pageConfig = ref({ currentPage: 1, pageSize: 10, total: 0 });
  const tableData = ref<AbnormalOrderResult[]>([]);

  const drawerVisible = ref(false);
  const detail = ref<AbnormalOrderResult>({});

  // 待处理时抽屉底部提示(商户端只读, 由平台运营人员处置)
  const drawerPendingTip = computed(() => $t('payment.order.abnormalOrder.footMerchantTip'));

  // 异常类型选项(前端枚举, 不依赖后端字典)
  const abnormalTypeOptions = computed(() => [
    // 关单后收款
    { label: $t('payment.order.abnormalOrder.typeClosePaid'), value: 'close_paid' },
    // 失败后收款
    { label: $t('payment.order.abnormalOrder.typeFailPaid'), value: 'fail_paid' },
    // 撤销后收款
    { label: $t('payment.order.abnormalOrder.typeCancelPaid'), value: 'cancel_paid' },
    // 金额不一致
    { label: $t('payment.order.abnormalOrder.typeAmountMismatch'), value: 'amount_mismatch' },
    // 成功后状态冲突
    { label: $t('payment.order.abnormalOrder.typeSuccessConflict'), value: 'success_conflict' },
  ]);

  // 发现来源选项
  const sourceOptions = computed(() => [
    // 通道回调
    { label: $t('payment.order.abnormalOrder.sourceCallback'), value: 'callback' },
    // 同步查单
    { label: $t('payment.order.abnormalOrder.sourceSync'), value: 'sync' },
    // 定时任务
    { label: $t('payment.order.abnormalOrder.sourceJob'), value: 'job' },
  ]);

  // 处理状态选项
  const handleStatusOptions = computed(() => [
    // 待处理
    { label: $t('payment.order.abnormalOrder.statusPending'), value: 'pending' },
    // 已确认成功
    { label: $t('payment.order.abnormalOrder.statusConfirmed'), value: 'confirmed' },
    // 已忽略
    { label: $t('payment.order.abnormalOrder.statusIgnored'), value: 'ignored' },
  ]);

  const queryFields = computed<QueryField[]>(() => [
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
      type: 'list',
      field: 'abnormalType',
      // 异常类型
      name: $t('payment.order.abnormalOrder.abnormalType'),
      selectList: abnormalTypeOptions.value,
    },
    {
      type: 'list',
      field: 'source',
      // 发现来源
      name: $t('payment.order.abnormalOrder.sourceLabel'),
      selectList: sourceOptions.value,
    },
    {
      type: 'list',
      field: 'handleStatus',
      // 处理状态
      name: $t('payment.order.abnormalOrder.handleStatusLabel'),
      selectList: handleStatusOptions.value,
    },
    {
      type: 'string',
      field: 'outOrderNo',
      // 通道订单号
      name: $t('payment.order.field.outOrderNo'),
    },
  ]);

  function abnormalTypeLabel(type?: string) {
    const hit = abnormalTypeOptions.value.find((o) => o.value === type);
    return hit ? hit.label : type || '-';
  }

  function sourceLabel(source?: string) {
    const hit = sourceOptions.value.find((o) => o.value === source);
    return hit ? hit.label : source || '-';
  }

  // 资金状态翻译(复用资金凭证状态词条)
  function fundStatusLabel(status?: string): string {
    if (!status) return '-';
    return $t(`payment.order.fundStatus.${status}`);
  }

  // 处理状态颜色
  function handleStatusColor(status?: string): string {
    if (status === 'pending') return 'warning';
    if (status === 'confirmed') return 'success';
    return 'default';
  }

  // 处理状态翻译
  function handleStatusLabel(status?: string): string {
    if (status === 'pending') return $t('payment.order.abnormalOrder.statusPending');
    if (status === 'confirmed') return $t('payment.order.abnormalOrder.statusConfirmed');
    if (status === 'ignored') return $t('payment.order.abnormalOrder.statusIgnored');
    return status || '-';
  }

  async function queryPage() {
    loading.value = true;
    try {
      const { data } = await AbnormalOrderApi.page({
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

  async function handleView(row: AbnormalOrderResult) {
    drawerVisible.value = true;
    detail.value = row;
    if (row.id) {
      const { data } = await AbnormalOrderApi.getById(row.id);
      if (data) {
        detail.value = data;
      }
    }
  }

  /**
   * 清除一次性预填参数 tradeNo(消费后清参)
   *
   * 仅在菜单开启 query_sync(页签按 path 记账, meta.fullPathKey=false)时清理:
   * 清参会改变 fullPath, 页签 key 若含 query 会裂出独立页签, 且 keep-alive 实例名变化导致整页重挂(预填丢失);
   * 按 path 记账时页签 key 稳定, 清参只影响地址栏, 组件实例与查询表单保持。
   */
  function clearTradeNoQuery() {
    if (route.meta.fullPathKey !== false || !route.query.tradeNo) {
      return;
    }
    const restQuery = { ...route.query };
    delete restQuery.tradeNo;
    void router.replace({ path: route.path, query: restQuery });
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 详情页「去处置」跳转: 按路由携带的交易号预填查询(空则查全部)
    const routeTradeNo = route.query.tradeNo;
    if (typeof routeTradeNo === 'string' && routeTradeNo) {
      queryForm.value.tradeNo = routeTradeNo;
      // 预填只消费一次: 读入后清掉 URL 参数, 避免页签切换/刷新一直带着该筛选条件
      clearTradeNoQuery();
    }
    queryPage();
  });

  // 同路由 query 变化时(keep-alive 复用组件不再走 onMounted)重新预填并查询
  watch(
    () => route.query.tradeNo,
    (tradeNo) => {
      if (typeof tradeNo === 'string' && tradeNo) {
        queryForm.value.tradeNo = tradeNo;
        pageConfig.value.currentPage = 1;
        clearTradeNoQuery();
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
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }" />
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <vxe-column field="tradeNo" :title="$t('payment.order.field.tradeNo')" :min-width="200" show-overflow />
          <vxe-column field="bizOrderNo" :title="$t('payment.order.field.bizOrderNo')" :min-width="170" show-overflow />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="110" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
          </vxe-column>
          <!-- 通道金额(分; 金额不一致异常时用于与订单金额对比, 无值显示占位) -->
          <vxe-column
            field="channelAmount"
            :title="$t('payment.order.abnormalOrder.channelAmount')"
            :min-width="110"
            align="right"
          >
            <template #default="{ row }">{{ formatAmount(row.channelAmount) }}</template>
          </vxe-column>
          <vxe-column field="abnormalType" :title="$t('payment.order.abnormalOrder.abnormalType')" :min-width="120">
            <template #default="{ row }">
              <a-tag color="error">{{ abnormalTypeLabel(row.abnormalType) }}</a-tag>
            </template>
          </vxe-column>
          <vxe-column field="tradeStatus" :title="$t('payment.order.field.fundStatus')" :min-width="100" align="center">
            <template #default="{ row }">{{ fundStatusLabel(row.tradeStatus) }}</template>
          </vxe-column>
          <vxe-column field="source" :title="$t('payment.order.abnormalOrder.sourceLabel')" :min-width="100">
            <template #default="{ row }">{{ sourceLabel(row.source) }}</template>
          </vxe-column>
          <vxe-column
            field="createTime"
            :title="$t('payment.order.field.createTime')"
            :min-width="170"
            formatter="formatDateTime"
          />
          <vxe-column
            field="handleStatus"
            :title="$t('payment.order.abnormalOrder.handleStatusLabel')"
            :min-width="110"
            align="center"
          >
            <template #default="{ row }">
              <a-tag :color="handleStatusColor(row.handleStatus)">
                {{ handleStatusLabel(row.handleStatus) }}
              </a-tag>
            </template>
          </vxe-column>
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

    <!-- 异常订单详情抽屉(商户端只读: 无处置按钮, 不显示商户行) -->
    <AbnormalOrderDetailDrawer v-model:open="drawerVisible" :record="detail" :pending-tip="drawerPendingTip" />
  </div>
</template>
