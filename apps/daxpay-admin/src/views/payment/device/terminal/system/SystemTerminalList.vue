<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { ContextScopeAlert } from '@daxpay/ui-biz/components/context-scope-alert';
  import { PageTitleBar } from '@daxpay/ui-biz/components/page-title-bar';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { useContextScope } from '@daxpay/ui-biz/hooks/useContextScope';
  import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';
  import { useOwnRouteQuery } from '@daxpay/ui-biz/hooks/useOwnRouteQuery';

  import { TerminalDeviceApi, type TerminalDeviceResult } from '#/api/payment/device/terminal.api';
  import { MerchantApi, type MerchantInfo } from '#/api/payment/merchant/merchant.api';
  import { MchStoreInfoApi, storeOptionLoader } from '#/api/payment/merchant/store.api';
  import { BQuery, type QueryField } from '#/components/query';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { normalizeRouteQueryValue, useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';

  import TerminalChannelDrawer from '../components/TerminalChannelDrawer.vue';
  import SystemTerminalEdit from './SystemTerminalEdit.vue';

  defineOptions({ name: 'SystemTerminalList' });

  const router = useRouter();

  // 商户号从路由 query 获取
  const routeContext = useRequiredRouteQuery({
    keys: ['mchNo'],
    messageKey: 'payment.common.route.missingMchNo',
    fallbackPath: '/payment/merchant',
  });
  // 模板只对顶层 ref 自动解包: 缺参占位须绑定顶层的 isValid(写 routeContext.isValid 恒为真)
  const { isValid: routeValid } = routeContext;
  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(260);

  const mchNo = computed(() => routeContext.query.value.mchNo);
  // 本页签的路由参数: 仅本页签激活时有值(keep_alive 缓存态不会读到别的页签的 query)
  const ownQuery = useOwnRouteQuery('/payment/device/terminal/system');
  // 是否由门店工作台跳入(回退时原路返回门店工作台, 其余回商户工作台)
  const fromStore = computed(() => normalizeRouteQueryValue(ownQuery.value?.from) === 'store');
  const { setTabObjectTitle } = useDynamicTabTitle($t('payment.device.terminal.systemTitle'));
  // 商户信息（用于标题展示商户名称）
  const merchantInfo = ref<MerchantInfo>({});

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const editRef = ref<InstanceType<typeof SystemTerminalEdit>>();
  const bindRef = ref<InstanceType<typeof TerminalChannelDrawer>>();

  const queryForm = ref<Record<string, any>>({});
  // 门店层上下文(门店工作台跳入): URL 带 storeNo 时锁定并回显门店筛选, 提供「查看全部」退出;
  // 商户层(mchNo)由上方必填路由参数固定、不属上下文键, 本页仍是「某商户的终端台账」。
  // 一个上下文 = 一个独立页签: 页内不改 URL, 门店层的页签标题「门店名 · 商户终端」与退出跳转均由 hook 承担
  const scope = useContextScope({
    routePath: '/payment/device/terminal/system',
    entryKeys: ['storeNo'],
    queryForm,
    // 门店名解析(提示条与页签标题用): 按门店号精确查一次, 失败回落门店号
    resolveName: {
      storeNo: async (storeNo) => {
        const { data } = await MchStoreInfoApi.page({
          current: 1,
          size: 1,
          mchNo: mchNo.value,
          storeNo,
        });
        return data?.records?.[0]?.storeName || undefined;
      },
    },
    reload: () => {
      pageConfig.value.currentPage = 1;
      queryPage();
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包; 行为方法统一经 scope 调用
  const { active: scopeActive, applyLock, blockedByLock, exitScope, scopeText } = scope;

  const queryFields = computed<QueryField[]>(() => {
    const fields: QueryField[] = [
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
        type: 'store',
        field: 'storeNo',
        // 门店
        name: $t('payment.device.terminal.field.store'),
        placeholder: $t('common.pleaseSelect'),
        // 门店选择仅限本商户(商户由路由固定)
        storeMchNo: mchNo.value ? String(mchNo.value) : undefined,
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
    ];

    // 门店层上下文进入时锁定回显(disabled)并前置展示, 避免被 BQuery 默认折叠; 退出走提示条「查看全部」
    return applyLock(fields);
  });

  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  const tableData = ref<TerminalDeviceResult[]>([]);

  /**
   * 分页查询
   */
  function queryPage() {
    if (!mchNo.value) {
      loading.value = false;
      return;
    }
    loading.value = true;
    TerminalDeviceApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      mchNo: mchNo.value,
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

  function resetQuery() {
    // 重置保留门店层上下文锁定值(退出走提示条「查看全部」), 其余筛选清空
    scope.resetQuery();
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  function handlePageChange({ currentPage, pageSize }: any) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  function handleAdd() {
    // 门店层上下文进入时新增终端默认归属当前门店
    editRef.value?.showAdd(mchNo.value!, scope.lockedValues.value.storeNo || undefined);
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
   *   跳到新终端所属门店的上下文页签, 未选门店则跳到商户层
   * payload 为空(编辑既有终端)时保持原行为, 直接重查
   */
  function handleEditOk(payload?: { storeNo?: string }) {
    if (!payload) {
      queryPage();
      return;
    }
    const storeNo = payload.storeNo || undefined;
    if (!blockedByLock({ storeNo })) {
      if (scope.clearManualFilters()) {
        message.info($t('components.contextScope.manualFilterCleared'));
      }
      queryPage();
      return;
    }
    const jumpText = storeNo
      ? $t('components.contextScope.outOfScopeJumpStore')
      : $t('components.contextScope.outOfScopeJumpMch');
    confirm({
      okText: $t('components.contextScope.goView'),
      cancelText: $t('components.contextScope.stayHere'),
      content: `${$t('components.contextScope.outOfScope', { scope: scopeText.value })}。${jumpText}`,
      // 本页必带商户号: 跳门店层带 storeNo, 跳商户层只带 mchNo; 目标页签此前已打开时让它重查才能看到新终端
      onOk() {
        return storeNo
          ? exitScope({ mchNo: mchNo.value || '', storeNo }, { reload: true })
          : exitScope({ mchNo: mchNo.value || '' }, { reload: true });
      },
    });
  }

  function handleBind(row: TerminalDeviceResult) {
    bindRef.value?.show({ name: row.name, terminalNo: row.terminalNo || '' });
  }

  /**
   * 删除商户终端
   */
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

  onMounted(() => {
    if (!routeContext.isValid.value) {
      return;
    }
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    // 加载商户信息用于标题展示
    loadMerchantInfo();
    // 门店层上下文(storeNo)已由 useContextScope 在 setup 阶段写入查询条件, 这里只发起首次查询
    queryPage();
  });

  /**
   * 查看全部门店终端: 在新页签打开(已开则激活)商户层终端台账(仅保留 mchNo), 当前门店层页签原样保留
   *
   * 门店层上下文的唯一退出出口; 不改当前页签的 URL, 返回按钮的入口判定(from=store)不受影响。
   */
  function handleShowAllStores() {
    void exitScope({ mchNo: mchNo.value });
  }

  /**
   * 返回上级工作台(门店工作台进入时回门店工作台, 其余回商户工作台)
   *
   * 跨页导航(跳到别的工作台页面), 不是页内的上下文切换, 因此保留 router.push
   */
  function handleBack() {
    // 门店工作台入口携带 from=store + 门店 id/storeNo, 原路返回
    if (fromStore.value) {
      router.push({
        path: '/payment/merchant/store/workbench',
        query: {
          id: String(ownQuery.value?.id ?? ''),
          storeNo: String(ownQuery.value?.storeNo ?? ''),
          mchNo: mchNo.value,
        },
      });
      return;
    }
    router.push({
      path: '/payment/merchant/manage',
      query: { mchNo: mchNo.value },
    });
  }

  /**
   * 加载商户信息
   *
   * 页签标题按上下文分层: 商户层(未锁门店)由本页设为「商户名 · 商户终端」; 门店层由 useContextScope
   * 设为「门店名 · 商户终端」, 本页不再设置——商户名解析是异步的, 迟到时若照设会把 hook 设好的门店名标题覆盖回去
   */
  function loadMerchantInfo() {
    if (!mchNo.value) return;
    MerchantApi.findByMchNo(mchNo.value).then(({ data }) => {
      if (data) {
        merchantInfo.value = data;
        if (!scope.active.value) {
          // 页签标题动态化为「{商户名} · 商户终端」(与菜单 i18n_key 及页头保持同一口径)
          setTabObjectTitle(data.mchName || '');
        }
      }
    });
  }
</script>

<template>
  <RouteQueryMissingState
    v-if="!routeValid"
    :description="$t('payment.common.route.missingMchNo')"
    :back-text="$t('payment.merchant.workbench.workbench.backToList')"
    @back="routeContext.goFallback"
  />
  <div v-else class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <!-- 门店层上下文提示: 门店工作台跳入时门店筛选已锁定, 正文只描述锁定的门店; 「查看全部」在新页签打开商户层终端台账, 当前页签保留 -->
    <div v-if="scopeActive" class="mb-4">
      <ContextScopeAlert @show-all="handleShowAllStores">
        {{
          $t('components.contextScope.alertBody', {
            scope: scopeText,
            target: $t('components.contextScope.targetTerminal'),
          })
        }}
      </ContextScopeAlert>
    </div>
    <a-card>
      <template #title>
        <!-- 全站统一定名「商户终端」, 与菜单/页签同口径 -->
        <PageTitleBar
          back
          :title="$t('payment.device.terminal.systemTitle')"
          :name="merchantInfo.mchName || ''"
          @back="handleBack"
        />
      </template>
      <BQuery
        :fields="queryFields"
        :query-params="queryForm"
        :store-loader="storeOptionLoader"
        @query="queryPage"
        @reset="resetQuery"
      />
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
    <TerminalChannelDrawer ref="bindRef" />
  </div>
</template>
