<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type { AllocChannelMchOption, AllocGroupApiAdapter, AllocGroupResult } from './types';

  import { computed, onMounted, ref, watch } from 'vue';

  import { IconifyIcon } from '@vben/icons';
  import { $t } from '@vben/locales';

  import { productI18nMap } from '../../enums/payment/productEnum';
  import { useContextScope } from '../../hooks/use-context-scope';
  import { useActionColumnWidth } from '../../hooks/useActionColumnWidth';
  import { useMessage } from '../../hooks/useMessage';
  import { formatRatioPercent } from '../../utils/alloc-ratio';
  import { ChannelMerchantSelect } from '../channel';
  import { ContextScopeAlert } from '../context-scope-alert';
  import { MerchantSelect } from '../merchant-select';
  import { NameNoCell } from '../name-no-cell';
  import AllocGroupFormDrawer from './AllocGroupFormDrawer.vue';
  import AllocGroupMemberDrawer from './AllocGroupMemberDrawer.vue';

  defineOptions({ name: 'AllocGroupManage' });

  /**
   * 分账组管理(两端共用主体)
   *
   * 分账组 = 一组「已报备接收方 + 分账比例」的集合, 发起分账时可按组提交组号, 由后端按比例拆分金额;
   * 每个通道商户可设一个默认组(自动分账未指定分账组时使用)。
   * 接口由各端适配器注入(运营端 /admin/alloc-group/*, 商户端 /mch/alloc-group/*);
   * 从通道商户工作台带 channelMchNo/mchNo 跳入时按上下文作用域锁定对应筛选(菜单直连保持全部可选)。
   */
  const props = withDefaults(
    defineProps<{
      /** 分账组接口适配器(各端注入) */
      adapter: AllocGroupApiAdapter;
      /**
       * 固定支付产品范围(通道子页注入)
       *
       * 单项时产品直接取该值, 不再依赖选中的通道商户反解; 多项(mock 的 mock_pay/mock_isv 共用子页)时
       * 仍按选中通道商户反解; 不传保持跨通道总览(共享页行为不变)。通道商户候选同步按此收窄。
       */
      fixedProducts?: string[];
      /** 只读模式(运营端全局台账): 隐藏新建/编辑/删除/默认组/成员维护, 仅保留查询与成员查看 */
      readonly?: boolean;
      /** 本页路由 path(上下文作用域按页签门控) */
      routePath?: string | string[];
      /** 是否展示所属商户列与筛选(运营端 true, 商户端登录态已限定商户) */
      showMerchant?: boolean;
    }>(),
    {
      fixedProducts: () => [],
      readonly: false,
      routePath: undefined,
      showMerchant: false,
    },
  );

  const { confirm, message } = useMessage();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(props.readonly ? 110 : 200);

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();
  const formDrawerRef = ref<InstanceType<typeof AllocGroupFormDrawer>>();
  const memberDrawerRef = ref<InstanceType<typeof AllocGroupMemberDrawer>>();

  const queryForm = ref<Record<string, any>>({});
  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });
  const tableData = ref<AllocGroupResult[]>([]);

  /** 通道商户候选(查询筛选、新建表单与成员抽屉的产品解析共用) */
  const channelMchOptions = ref<AllocChannelMchOption[]>([]);
  const channelMchLoading = ref(false);

  // 上下文作用域: URL 带 mchNo/channelMchNo 进入时锁定(通道商户工作台磁贴), 下级筛选保持可选;
  // 菜单直连(无上下文参数)保持全部可选; 页内不改 URL, 退出走 exitScope 新开页签
  const scope = useContextScope({
    routePath: props.routePath,
    entryKeys: ['mchNo', 'channelMchNo'],
    queryForm,
    resolveMerchant: props.adapter.merchantLoader
      ? async (mchNo: string) => {
          const result = await props.adapter.merchantLoader!({ keyword: mchNo });
          const item = (result.records ?? []).find((option) => option.mchNo === mchNo);
          return item ? { mchName: item.mchName } : undefined;
        }
      : undefined,
    reload: () => {
      pageConfig.value.currentPage = 1;
      queryPage();
    },
  });
  // 作用域状态取成顶层绑定: ComputedRef 嵌在普通对象上不会被模板自动解包; 行为方法统一经 scope 调用
  const { active, scopeText } = scope;

  /** 新建时锁定带入的商户/通道商户(上下文作用域内不允许选到锁定范围之外) */
  const lockedMchNo = computed(() => scope.lockedValues.value.mchNo ?? '');
  const lockedChannelMchNo = computed(() => scope.lockedValues.value.channelMchNo ?? '');

  /** 商户选择器加载器(运营端必传; 商户端不展示商户字段, 兜底空集合避免绑定 undefined) */
  const merchantLoader = computed(
    () => props.adapter.merchantLoader ?? (() => Promise.resolve({ records: [], total: 0 })),
  );

  /** 支付产品展示名(无产品时返回空, 由 NameNoCell 只展示通道商户号) */
  function productLabel(product?: string): string {
    if (!product) {
      return '';
    }
    const i18nKey = productI18nMap[product];
    return i18nKey ? $t(i18nKey) : product;
  }

  /** 固定单产品(通道子页只固定一个产品时直接决定产品, 多项时留空走通道商户反解) */
  const fixedProduct = computed(() => (props.fixedProducts.length === 1 ? (props.fixedProducts[0] ?? '') : ''));

  /** 通道商户候选是否落在本页固定产品范围内(未传固定产品时全量保留) */
  function matchFixedProduct(option: AllocChannelMchOption): boolean {
    if (props.fixedProducts.length === 0) {
      return true;
    }
    return props.fixedProducts.includes(option.product ?? '');
  }

  /** 行内通道商户的支付产品(固定单产品优先, 否则按通道商户号反解) */
  function rowProduct(channelMchNo?: string): string {
    if (fixedProduct.value) {
      return fixedProduct.value;
    }
    return channelMchOptions.value.find((option) => option.channelMchNo === channelMchNo)?.product || '';
  }

  /**
   * 加载通道商户候选(只含支持分账的产品, 适配器已过滤)
   *
   * 返回 false 表示请求期间商户又变了(旧响应作废, 由最新一次加载收敛);
   * 手动选中的通道商户不在新候选内时清空(上下文锁定值保留, 只影响回显);
   * 通道子页按固定产品再收窄候选(适配器只保证产品在支持范围内, 具体通道由本页决定)。
   */
  function loadChannelMchOptions(): Promise<boolean> {
    channelMchLoading.value = true;
    const mchNo = queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined;
    return props.adapter
      .loadChannelMchOptions(mchNo)
      .then((list) => {
        const latestMchNo = queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined;
        if (latestMchNo !== mchNo) {
          return false;
        }
        channelMchOptions.value = (list || []).filter((option) => matchFixedProduct(option));
        const current = queryForm.value.channelMchNo ? String(queryForm.value.channelMchNo) : '';
        if (
          current &&
          !lockedChannelMchNo.value &&
          !channelMchOptions.value.some((option) => option.channelMchNo === current)
        ) {
          queryForm.value.channelMchNo = undefined;
        }
        return true;
      })
      .catch(() => {
        const latestMchNo = queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined;
        if (latestMchNo === mchNo) {
          channelMchOptions.value = [];
        }
        return false;
      })
      .finally(() => {
        channelMchLoading.value = false;
      });
  }

  /**
   * 分页查询分账组
   */
  function queryPage() {
    loading.value = true;
    props.adapter
      .page({
        pageNo: pageConfig.value.currentPage,
        pageSize: pageConfig.value.pageSize,
        ...queryForm.value,
      })
      .then((res) => {
        tableData.value = res.records || [];
        pageConfig.value.total = Number(res.total) || 0;
      })
      .catch(() => {
        tableData.value = [];
        pageConfig.value.total = 0;
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /**
   * 重置: 锁定态只清可选字段(不退出作用域)
   */
  function resetQuery() {
    scope.resetQuery();
    pageConfig.value.currentPage = 1;
    loadChannelMchOptions();
    queryPage();
  }

  function handleQuery() {
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  function handlePageChange({ currentPage, pageSize }: { currentPage: number; pageSize: number }) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  // 商户筛选变化: 通道商户候选收窄并按新商户重查(父级变化后保持筛选条与表格口径一致)
  watch(
    () => queryForm.value.mchNo,
    () => {
      loadChannelMchOptions().then((applied) => {
        if (!applied) {
          return;
        }
        pageConfig.value.currentPage = 1;
        queryPage();
      });
    },
  );

  // 通道商户变化: 运营端未锁定商户时带出归属商户(与分账接收方页同口径, 供筛选与新建表单复用)
  watch(
    () => queryForm.value.channelMchNo,
    (value) => {
      if (!props.showMerchant || lockedMchNo.value) {
        return;
      }
      const next = value ? String(value) : '';
      if (!next) {
        return;
      }
      const option = channelMchOptions.value.find((item) => item.channelMchNo === next);
      if (option?.mchNo && queryForm.value.mchNo !== option.mchNo) {
        queryForm.value.mchNo = option.mchNo;
      }
    },
  );

  /**
   * 打开新建抽屉(带入查询条已选/上下文锁定的通道商户, 避免重复选择)
   */
  function handleCreate() {
    const queryChannelMchNo = queryForm.value.channelMchNo ? String(queryForm.value.channelMchNo) : '';
    const matched = channelMchOptions.value.some((option) => option.channelMchNo === queryChannelMchNo);
    formDrawerRef.value?.openCreate({
      channelMchNo: lockedChannelMchNo.value || (matched ? queryChannelMchNo : undefined),
      mchNo: lockedMchNo.value || (queryForm.value.mchNo ? String(queryForm.value.mchNo) : undefined),
    });
  }

  /**
   * 打开编辑抽屉(归属只读, 名称与成员可改)
   */
  function handleEdit(row: AllocGroupResult) {
    formDrawerRef.value?.openEdit(row, rowProduct(row.channelMchNo));
  }

  /**
   * 打开成员配置(独立成员抽屉: 可维护时按批量覆盖保存, 只读态仅查看成员与合计)
   */
  function handleMemberConfig(row: AllocGroupResult) {
    memberDrawerRef.value?.open(row, rowProduct(row.channelMchNo));
  }

  /**
   * 更多操作菜单(设为默认/取消默认, 删除置底并标红)
   */
  function getActionMenu(row: AllocGroupResult): MenuProps {
    const items: { danger?: boolean; key: string; label: string }[] = [
      row.defaultGroup
        ? { key: 'clear-default', label: $t('payment.allocGroup.action.clearDefault') }
        : { key: 'set-default', label: $t('payment.allocGroup.action.setDefault') },
      { danger: true, key: 'delete', label: $t('payment.allocGroup.action.delete') },
    ];
    return {
      items,
      onClick: ({ key }: { key: string }) => {
        switch (key) {
          case 'clear-default': {
            handleClearDefault(row);
            break;
          }
          case 'delete': {
            handleDelete(row);
            break;
          }
          case 'set-default': {
            handleSetDefault(row);
            break;
          }
        }
      },
    };
  }

  /**
   * 设为默认组(自动分账未指定分账组时使用)
   */
  function handleSetDefault(row: AllocGroupResult) {
    confirm({
      title: $t('payment.allocGroup.confirm.setDefaultTitle'),
      content: $t('payment.allocGroup.confirm.setDefaultContent', { name: row.name || row.groupNo }),
      okText: $t('payment.allocGroup.action.setDefault'),
      cancelText: $t('payment.allocGroup.action.cancel'),
      onOk() {
        return props.adapter.setDefault(row.id!).then(() => {
          message.success($t('payment.allocGroup.message.setDefaultSuccess'));
          queryPage();
        });
      },
    });
  }

  /**
   * 取消默认组
   */
  function handleClearDefault(row: AllocGroupResult) {
    confirm({
      title: $t('payment.allocGroup.confirm.clearDefaultTitle'),
      content: $t('payment.allocGroup.confirm.clearDefaultContent', { name: row.name || row.groupNo }),
      okText: $t('payment.allocGroup.action.clearDefault'),
      cancelText: $t('payment.allocGroup.action.cancel'),
      onOk() {
        return props.adapter.clearDefault(row.id!).then(() => {
          message.success($t('payment.allocGroup.message.clearDefaultSuccess'));
          queryPage();
        });
      },
    });
  }

  /**
   * 删除分账组(默认组需先取消默认, 避免自动分账失去默认组)
   */
  function handleDelete(row: AllocGroupResult) {
    if (row.defaultGroup) {
      message.warning($t('payment.allocGroup.message.defaultCannotDelete'));
      return;
    }
    confirm({
      title: $t('payment.allocGroup.confirm.deleteTitle'),
      content: $t('payment.allocGroup.confirm.deleteContent', { name: row.name || row.groupNo }),
      okText: $t('payment.allocGroup.action.delete'),
      cancelText: $t('payment.allocGroup.action.cancel'),
      okButtonProps: { danger: true },
      onOk() {
        return props.adapter.remove(row.id!).then(() => {
          message.success($t('payment.allocGroup.message.deleteSuccess'));
          queryPage();
        });
      },
    });
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    loadChannelMchOptions();
    // URL 上下文(mchNo/channelMchNo)预置已由 useContextScope 在 setup 阶段完成, 这里只发起首次查询
    queryPage();
  });
</script>

<template>
  <div class="list-page-compact">
    <div v-if="active" class="mb-4">
      <ContextScopeAlert
        :action-text="$t('payment.allocGroup.contextScope.showAll')"
        @show-all="scope.exitScope()"
      >
        {{ $t('payment.allocGroup.contextScope.alert', { scope: scopeText }) }}
      </ContextScopeAlert>
    </div>

    <a-card>
      <a-form layout="inline" class="!mb-0">
        <a-form-item v-if="showMerchant" :label="$t('payment.allocGroup.query.merchant')">
          <MerchantSelect
            v-model="queryForm.mchNo"
            :disabled="!!lockedMchNo"
            :loader="merchantLoader"
            :placeholder="$t('payment.allocGroup.query.selectPlaceholder')"
            style="width: 240px"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.allocGroup.query.channelMch')">
          <ChannelMerchantSelect
            v-model:value="queryForm.channelMchNo"
            :disabled="!!lockedChannelMchNo || channelMchLoading"
            :options="channelMchOptions"
            :placeholder="$t('payment.allocGroup.query.selectPlaceholder')"
            style="width: 300px"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.allocGroup.query.keyword')">
          <a-input
            v-model:value="queryForm.keyword"
            allow-clear
            :placeholder="$t('payment.allocGroup.query.keywordPlaceholder')"
            style="width: 240px"
            @press-enter="handleQuery"
          />
        </a-form-item>
        <a-form-item>
          <a-space>
            <a-button type="primary" @click="handleQuery">{{ $t('payment.allocGroup.action.query') }}</a-button>
            <a-button @click="resetQuery">{{ $t('payment.allocGroup.action.reset') }}</a-button>
          </a-space>
        </a-form-item>
      </a-form>
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-button v-if="!readonly" type="primary" @click="handleCreate">
              {{ $t('payment.allocGroup.action.create') }}
            </a-button>
          </template>
        </vxe-toolbar>
        <vxe-table
          ref="xTable"
          :row-config="{ keyField: 'id' }"
          :data="tableData"
          :loading="loading"
          :empty-text="$t('payment.allocGroup.empty')"
        >
          <vxe-column type="seq" :title="$t('payment.allocGroup.column.seq')" width="60" align="center" />
          <vxe-column field="name" :title="$t('payment.allocGroup.column.name')" :min-width="240" show-overflow>
            <template #default="{ row }">
              <a v-if="!readonly" class="vben-link" @click="handleEdit(row)">
                <NameNoCell :name="row.name" :no="row.groupNo" />
              </a>
              <NameNoCell v-else :name="row.name" :no="row.groupNo" />
            </template>
          </vxe-column>
          <vxe-column v-if="showMerchant" field="mchNo" :title="$t('payment.allocGroup.column.mchNo')" :min-width="150" show-overflow>
            <template #default="{ row }">{{ row.mchNo || '-' }}</template>
          </vxe-column>
          <vxe-column field="channelMchNo" :title="$t('payment.allocGroup.column.channelMchNo')" :min-width="240" show-overflow>
            <template #default="{ row }">
              <NameNoCell :name="productLabel(rowProduct(row.channelMchNo))" :no="row.channelMchNo" />
            </template>
          </vxe-column>
          <vxe-column field="defaultGroup" :title="$t('payment.allocGroup.column.defaultGroup')" :min-width="90" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.defaultGroup" color="blue">{{ $t('payment.allocGroup.tag.defaultGroup') }}</a-tag>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <vxe-column field="memberCount" :title="$t('payment.allocGroup.column.memberCount')" :min-width="90" align="center">
            <template #default="{ row }">{{ row.memberCount ?? 0 }}</template>
          </vxe-column>
          <vxe-column field="totalRatio" :title="$t('payment.allocGroup.column.totalRatio')" :min-width="100" align="center">
            <template #default="{ row }">{{ formatRatioPercent(row.totalRatio) }}</template>
          </vxe-column>
          <vxe-column
            field="updateTime"
            :title="$t('payment.allocGroup.column.updateTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('payment.allocGroup.column.action')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <a-button type="link" size="small" @click="handleMemberConfig(row)">
                  {{
                    readonly
                      ? $t('payment.allocGroup.action.memberView')
                      : $t('payment.allocGroup.action.memberConfig')
                  }}
                </a-button>
                <template v-if="!readonly">
                  <a-button type="link" size="small" @click="handleEdit(row)">
                    {{ $t('payment.allocGroup.action.edit') }}
                  </a-button>
                  <a-dropdown :menu="getActionMenu(row)">
                    <a-button type="link" size="small">
                      {{ $t('payment.allocGroup.action.more') }}
                      <IconifyIcon icon="ant-design:down-outlined" class="inline" />
                    </a-button>
                  </a-dropdown>
                </template>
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

    <AllocGroupFormDrawer
      ref="formDrawerRef"
      :adapter="adapter"
      :fixed-products="fixedProducts"
      @saved="queryPage"
    />

    <AllocGroupMemberDrawer
      ref="memberDrawerRef"
      :adapter="adapter"
      :readonly="readonly"
      @changed="queryPage"
    />
  </div>
</template>
