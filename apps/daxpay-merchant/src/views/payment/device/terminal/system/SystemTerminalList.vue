<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { ContextScopeAlert } from '@daxpay/ui-biz/components/context-scope-alert';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { useContextScope } from '@daxpay/ui-biz/hooks/useContextScope';

  import { TerminalDeviceApi, type TerminalDeviceResult } from '#/api/payment/device/terminal.api';
  import { MchStoreInfoApi } from '#/api/payment/merchant/store.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useMerchantContextStore } from '#/store/merchant-context';

  import TerminalChannelDrawer from '../components/TerminalChannelDrawer.vue';
  import SystemTerminalEdit from './SystemTerminalEdit.vue';

  defineOptions({ name: 'SystemTerminalList' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(260);

  // 商户上下文(登录态即可读, 不依赖 merchant:info:view)
  const ctxStore = useMerchantContextStore();

  // 当前商户号（取商户上下文，不走 URL；新增终端时传入）
  const mchNo = ref('');

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const editRef = ref<InstanceType<typeof SystemTerminalEdit>>();
  const channelRef = ref<InstanceType<typeof TerminalChannelDrawer>>();

  const queryForm = ref<Record<string, any>>({});

  // 门店下拉(商户端由登录态隔离, 只需基础信息)
  const storeOptions = ref<{ label: string; value: string }[]>([]);

  // 门店上下文: 门店工作台跳入时锁定门店筛选并前置回显, 重置只清其他筛选项,
  // 提示条「查看全部」是唯一退出出口(另开页签, 当前页签原样保留)。
  // 一个上下文 = 一个独立页签 = 一个独立组件实例(菜单 query_sync=false + keep_alive=true):
  // 页内不得改 URL, 退出上下文与新增后的跳转统一走 exitScope; 页签标题「主体名 · 菜单名」由 hook 处理, 本页不设置。
  const scope = useContextScope({
    routePath: '/mch/device/terminal',
    entryKeys: ['storeNo'],
    queryForm,
    // 主体名称解析: 查不到(或无查看权限)时由 hook 回落为门店号
    resolveName: {
      // 门店名: 按门店号等值分页查询一次(后端 storeNo 为 EQ 条件); 下拉选项截断 200 条, 不复用
      storeNo: async (storeNo) => {
        const { data } = await MchStoreInfoApi.page({ current: 1, size: 1, storeNo });
        return data?.records?.[0]?.storeName;
      },
    },
    reload: () => {
      pageConfig.value.currentPage = 1;
      queryPage();
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包; 行为方法统一经 scope 调用
  const { active: scopeActive, scopeText } = scope;

  const queryFields = computed<QueryField[]>(() =>
    scope.applyLock([
      {
        type: 'string',
        field: 'terminalNo',
        // 终端编码
        name: $t('payment.device.terminal.field.terminalNo'),
        placeholder: $t('common.pleaseInput'),
      },
      {
        type: 'string',
        field: 'name',
        // 终端名称
        name: $t('payment.device.terminal.field.name'),
        placeholder: $t('common.pleaseInput'),
      },
      {
        type: 'list',
        field: 'storeNo',
        // 门店
        name: $t('payment.device.terminal.field.store'),
        placeholder: $t('common.pleaseSelect'),
        selectList: storeOptions.value,
      },
      {
        type: 'list',
        field: 'enable',
        // 启用
        name: $t('payment.device.terminal.field.enable'),
        placeholder: $t('common.pleaseSelect'),
        selectList: [
          { label: $t('payment.device.terminal.enableYes'), value: true },
          { label: $t('payment.device.terminal.enableNo'), value: false },
        ],
      },
    ]),
  );

  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  const tableData = ref<TerminalDeviceResult[]>([]);

  /** 分页查询（后端强制当前商户） */
  function queryPage() {
    loading.value = true;
    TerminalDeviceApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      ...queryForm.value,
    })
      .then((res) => {
        tableData.value = res.data.records || [];
        pageConfig.value.total = Number(res.data.total) || 0;
        loading.value = false;
      })
      .catch(() => {
        loading.value = false;
      });
  }

  /** 重置: 只清其他筛选项, 保留门店锁定值(退出上下文走提示条「查看全部」) */
  function resetQuery() {
    scope.resetQuery();
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  /**
   * 查看全部: 在新页签打开不带门店参数的本页(已有则激活), 当前带参页签原样保留(不清筛选、不改标题、不重查)
   */
  function handleShowAll() {
    void scope.exitScope();
  }

  function handlePageChange({ currentPage, pageSize }: any) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  function handleAdd() {
    editRef.value?.showAdd(mchNo.value);
  }

  function handleEdit(row: TerminalDeviceResult) {
    editRef.value?.showEdit(row);
  }

  /**
   * 新增/编辑终端保存成功后的列表处理
   *
   * 页内不改 URL(一个上下文 = 一个独立页签)。payload 带归属时按新增终端的归属处理:
   * - 在当前锁定范围内: 清掉会挡住新终端的手动门店筛选(不动锁定值)后重查当前页签
   * - 不在范围内(门店上下文里新增时改选了其它门店或留空): 当前页签原样不动, 弹确认框提供跳转——
   *   跳到新终端所属门店的上下文页签, 未选门店则跳到全部终端
   * payload 为空(编辑既有终端)时保持原行为, 直接重查
   */
  function handleEditOk(payload?: { storeNo?: string }) {
    if (!payload) {
      queryPage();
      return;
    }
    const storeNo = payload.storeNo || undefined;
    if (!scope.blockedByLock({ storeNo })) {
      if (scope.clearManualFilters()) {
        message.info($t('components.contextScope.manualFilterCleared'));
      }
      queryPage();
      return;
    }
    const jumpText = storeNo
      ? $t('components.contextScope.outOfScopeJumpStore')
      : $t('components.contextScope.outOfScopeJumpAll');
    confirm({
      okText: $t('components.contextScope.goView'),
      cancelText: $t('components.contextScope.stayHere'),
      content: `${$t('components.contextScope.outOfScope', { scope: scopeText.value })}。${jumpText}`,
      // 未选门店时不带上下文键(查看全部终端); 目标页签此前已打开时让它重查, 才能看到新终端
      onOk() {
        return scope.exitScope(storeNo ? { storeNo } : undefined, { reload: true });
      },
    });
  }

  /** 打开「关联终端」抽屉(只读查看该商户终端关联的通道终端) */
  function handleBind(row: TerminalDeviceResult) {
    channelRef.value?.show({ terminalNo: row.terminalNo || '', name: row.name });
  }

  /**
   * 关联通道摘要分段: N 条 · 已报备 X · 异常 Y
   *
   * 返回分段数组便于模板逐段渲染, 异常段单独标红(异常数为 0 时不标红)
   */
  function channelSummary(row: TerminalDeviceResult) {
    const list = row.channelTerminals || [];
    return [
      {
        key: 'total',
        // 共 N 条
        text: $t('payment.device.terminal.summaryTotal', { count: list.length }),
        error: false,
      },
      {
        key: 'submitted',
        // 已报备 N
        text: $t('payment.device.terminal.summarySubmitted', {
          count: list.filter((item) => item.status === 'submit').length,
        }),
        error: false,
      },
      {
        key: 'error',
        // 异常 N
        text: $t('payment.device.terminal.summaryError', {
          count: list.filter((item) => item.status === 'error').length,
        }),
        error: list.some((item) => item.status === 'error'),
      },
    ];
  }

  /** 删除商户终端 */
  function handleDelete(row: TerminalDeviceResult) {
    confirm({
      // 确定删除该终端吗？
      content: $t('payment.device.terminal.confirmDelete'),
      onOk() {
        return TerminalDeviceApi.delete(row.id!).then(() => {
          message.success($t('common.operationSuccess'));
          queryPage();
        });
      },
    });
  }

  /** 加载当前商户上下文（新增终端时传入） */
  async function loadMerchantInfo() {
    await ctxStore.load();
    mchNo.value = ctxStore.mchNo;
  }

  /** 加载门店下拉（门店筛选） */
  function loadStoreOptions() {
    MchStoreInfoApi.page({ current: 1, size: 200 }).then(({ data }) => {
      storeOptions.value = (data?.records || []).map((item) => ({
        label: item.storeName ? `${item.storeName} (${item.storeNo})` : item.storeNo!,
        value: item.storeNo!,
      }));
    });
  }

  onMounted(async () => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // URL 上下文(storeNo)预置已由 useContextScope 在 setup 阶段完成(锁定并回显), 这里只准备选项与首次查询
    loadStoreOptions();
    await loadMerchantInfo();
    queryPage();
  });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <!-- 上下文提示: 仅在带参进入(门店被锁定)时显示, 页内手动筛选不触发; 锁定字段已前置, 「查看全部」在新页签打开, 当前页签原样保留 -->
    <div v-if="scopeActive" class="mb-4">
      <ContextScopeAlert @show-all="handleShowAll">
        {{
          $t('components.contextScope.alertBody', {
            scope: scopeText,
            target: $t('components.contextScope.targetTerminal'),
          })
        }}
      </ContextScopeAlert>
    </div>

    <a-card>
      <BQuery :fields="queryFields" :query-params="queryForm" @query="queryPage" @reset="resetQuery" />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-button v-if="hasPermission(PermCodes.Merchant.Terminal.MANAGE)" type="primary" @click="handleAdd">
              {{ $t('payment.device.terminal.add') }}
            </a-button>
          </template>
        </vxe-toolbar>
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column field="terminalNo" :title="$t('payment.device.terminal.field.terminalNo')" :min-width="200" />
          <vxe-column field="name" :title="$t('payment.device.terminal.field.name')" :min-width="140" />
          <vxe-column field="storeName" :title="$t('payment.device.terminal.field.store')" :min-width="150">
            <template #default="{ row }">
              <div v-if="row.storeNo" class="flex min-w-0 items-center gap-1">
                <!-- 门店名称单行省略(与 plus 终端列表口径一致: 只展示名称不拼门店号, 门店号仅作筛选条件) -->
                <span class="min-w-0 truncate" :title="row.storeName || row.storeNo">
                  {{ row.storeName || row.storeNo }}
                </span>
                <!-- 门店默认终端标记(设置/取消默认入口在门店工作台) -->
                <a-tag v-if="row.defaultTerminal" color="processing" class="!m-0 shrink-0 !text-xs">
                  {{ $t('payment.device.terminal.defaultTag') }}
                </a-tag>
              </div>
              <span v-else style="color: var(--text-color-placeholder)">-</span>
            </template>
          </vxe-column>
          <vxe-column
            field="channelTerminals"
            :title="$t('payment.device.terminal.field.relatedChannel')"
            :min-width="190"
            show-overflow
          >
            <template #default="{ row }">
              <template v-if="Array.isArray(row.channelTerminals)">
                <!-- 后端已下发: 空数组=未绑定, 非空=条数/已报备/异常摘要 -->
                <span v-if="row.channelTerminals.length === 0" style="color: var(--text-color-placeholder)">
                  {{ $t('payment.device.terminal.notBound') }}
                </span>
                <span v-else>
                  <template v-for="(item, index) in channelSummary(row)" :key="item.key">
                    <span v-if="index > 0"> · </span>
                    <span :class="item.error ? 'text-red-500' : ''">{{ item.text }}</span>
                  </template>
                </span>
              </template>
              <!-- 后端未下发 channelTerminals 时降级为「查看」入口, 不误显示未绑定 -->
              <a-button
                v-else-if="hasPermission(PermCodes.Merchant.Terminal.VIEW)"
                type="link"
                size="small"
                @click="handleBind(row)"
              >
                {{ $t('common.view') }}
              </a-button>
              <span v-else style="color: var(--text-color-placeholder)">-</span>
            </template>
          </vxe-column>
          <vxe-column
            field="enable"
            :title="$t('payment.device.terminal.field.enable')"
            :min-width="100"
            align="center"
          >
            <template #default="{ row }">
              <a-tag v-if="row.enable" color="green">{{ $t('payment.device.terminal.enableYes') }}</a-tag>
              <a-tag v-else color="default">{{ $t('payment.device.terminal.enableNo') }}</a-tag>
            </template>
          </vxe-column>
          <vxe-column
            field="remark"
            :title="$t('payment.device.terminal.field.remark')"
            :min-width="160"
            show-overflow
          />
          <vxe-column
            field="createTime"
            :title="$t('payment.device.terminal.field.createTime')"
            :min-width="180"
            formatter="formatDateTime"
          />
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <!-- 关联终端: 只读查看该商户终端已关联的通道终端 -->
                <a-button
                  v-if="hasPermission(PermCodes.Merchant.Terminal.VIEW)"
                  type="link"
                  size="small"
                  @click="handleBind(row)"
                >
                  {{ $t('payment.device.terminal.bindManage') }}
                </a-button>
                <a-button
                  v-if="hasPermission(PermCodes.Merchant.Terminal.MANAGE)"
                  type="link"
                  size="small"
                  @click="handleEdit(row)"
                >
                  {{ $t('common.edit') }}
                </a-button>
                <!-- 删除: 危险操作红色, 与关联终端/编辑平铺直出 -->
                <a-button
                  v-if="hasPermission(PermCodes.Merchant.Terminal.MANAGE)"
                  type="link"
                  size="small"
                  danger
                  @click="handleDelete(row)"
                >
                  {{ $t('common.delete') }}
                </a-button>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <div class="mt-3 flex justify-end">
          <vxe-pager
            v-model:current-page="pageConfig.currentPage"
            v-model:page-size="pageConfig.pageSize"
            :total="pageConfig.total"
            @page-change="handlePageChange"
          />
        </div>
      </a-card>
    </div>

    <SystemTerminalEdit ref="editRef" @ok="handleEditOk" />
    <TerminalChannelDrawer ref="channelRef" />
  </div>
</template>
