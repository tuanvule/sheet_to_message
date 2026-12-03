import { popupNotification } from "./popupNotification.js";
import { escapeHTML, fetchWithAuth, ParseDateTime, TimeAgoUTC } from "./uti/func.js";

const $ = document.querySelector.bind(document);
const $$ = document.querySelectorAll.bind(document);

export class RenderHandledFormRequestHandler {
    constructor() {
        this.form_configs = [];
        this.data = {};
        this.state = {
            sort_type: "newest",
            filter_keys: [],
            filters: {},
        }
        this.current_form_config = {};
        this.current_formId = null;
        this.showed_data = null;
        
        // Cache các DOM element thường xuyên sử dụng để tăng hiệu suất
        this.DOM = {
            submenu: $(".handled_notification_submenu"),
            notificationsBox: $(".handled_notification_box"),
            noRequestTitle: $(".handled_notification_no_request_title"),
            deleteAllBtn: $(".handled_notification_delete_all_btn"),
            deleteBtn: $(".handled_notification_delete_btn"),
            confirmBtn: $(".handled_notification_confirm_btn"),
            filterLeft: $(".handled_notification_filter-left"),
            filtingBar: $(".handled_notification_filting-bar"),
            notificationPc: $(".handled_notification_pc"),
            notificationMobile: $(".handled_notification_mobile"),
            sortDropdown: $(".handled_notification_sort-dropdown#handled_notification_sortSelect")
        };
        
        this.BindGlobalEvents();

        this.callback = null;
    }

    async Init(callback) {
        try {
            const res = await fetchWithAuth("/api/get-handled-request");
            const data = await res.json();
            if(res.status !== 500) {
                this.form_configs = data.formConfig
                this.data = data;
                console.log(data)
                this.RenderFormOnSideBar()
            } else {
              popupNotification.Init()
              popupNotification.Fail(data.message)
            }
        } catch(err) {
            console.error("init error: ", err);
        }
        this.callback = callback;
    }

    // Tách riêng event delegation tránh việc gán sự kiện nhiều lần khi render lại
    BindGlobalEvents() {

        // Event delegation cho Mobile List (Click vào nút 'chi tiết' hoặc 'đánh dấu')
        this.DOM.notificationMobile.addEventListener('click', (e) => {
            const detailBtn = e.target.closest('.handled_notification-mobile-footer-detail');
            const actionBtn = e.target.closest('.handled_notification-mobile-footer-action');
            
            if (detailBtn) {
                detailBtn.classList.toggle("active");
                detailBtn.classList.contains("active") ? detailBtn.innerHTML = `Thu gọn <i class="fa-solid fa-angle-up"></i>` : detailBtn.innerHTML = `Chi tiết <i class="fa-solid fa-angle-down"></i>`;
            }
            
            if (actionBtn && this.DOM.confirmBtn.classList.contains("active")) {
                const item = actionBtn.closest('.handled_notification_mobile_item');
                const checktype = "delete";
                
                const newType = item.dataset.checktype === "none" ? checktype : "none";
                item.dataset.checktype = newType;
                actionBtn.dataset.checktype = newType;
            }
        });

        // Xử lý blur cho mobile inputs (nếu focus ra ngoài -> tắt checkbox)
        this.DOM.notificationMobile.addEventListener('focusout', (e) => {
            if (e.target.classList.contains('value')) {
                const checkbox = e.target.parentElement.querySelector('input[type="checkbox"]');
                if (checkbox) checkbox.checked = false;
            }
        });

        // Event delegation cho PC Table (Click vào row)
        this.DOM.notificationPc.addEventListener('click', (e) => {
            const row = e.target.closest('.handled_notification_table-row');
            if (row && this.DOM.confirmBtn.classList.contains("active")) {
                const checktype = "delete";
                row.dataset.checktype = row.dataset.checktype === "none" ? checktype : "none";
            }
        });

        // Gán sự kiện cho các nút hành động tổng
        this.DOM.deleteAllBtn.onclick = () => this.HandleActionState("delete_all");
        this.DOM.deleteBtn.onclick = () => this.HandleActionState("delete");
        
        this.DOM.confirmBtn.onclick = async () => {
            const action_type = "delete";
            const id_list = [];
            
            const selector = window.mobileCheck() ? ".handled_notification_mobile_item" : ".handled_notification_table-row";
            const items = $$(selector);
            
            items.forEach(item => {
                if (item.dataset.checktype === action_type) {
                    id_list.push(item.dataset.id);
                }
            });

            if (id_list.length === 0) return;

            popupNotification.Init("YESNO");
            popupNotification.ShowYesNoNotification(`Bạn có chắc muốn xóa ${id_list.length} thông báo đã chọn?`, async () => {
                const res = await fetchWithAuth("/api/processing_notify", {
                    method: "POST",
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id_list, action_type })
                });

                if(res.status === 200) {
                    // Xóa khỏi UI
                    id_list.forEach(id => {
                        const el = $(`${selector}[data-id="${id}"]`);
                        if (el) el.remove();
                    });

                    // Cập nhật state nội bộ
                    this.showed_data = this.showed_data.filter(data => !id_list.includes(data.id));
                    this.data.forms_request[this.current_form_config.formName] = 
                        this.data.forms_request[this.current_form_config.formName].filter(data => !id_list.includes(data.id));
                    
                    const unread = parseInt(localStorage.getItem("numberOfUnreadMessages") || "0");
                    localStorage.setItem("numberOfUnreadMessages", Math.max(0, unread - id_list.length));
                    
                    this.HandleActionState("no_action"); // Reset state
                    this.callback && this.callback(); // Gọi lại callback nếu có
                } else {
                    popupNotification.Init();
                    popupNotification.Fail("Xóa thất bại, vui lòng thử lại");
                }
            });
        }
    }

    RenderFormOnSideBar() {
        let form_items = ``;
        this.form_configs.forEach((data, i) => {
            if(i === 0) this.current_formId = data.formId;
            const requests = this.data.forms_request[data.formName];
            const unhandledCount = requests ? requests.length : 0;
            
            form_items += `
              <li class="handled_notification_submenu_item ${i === 0 ? "active" : ""}" data-formid="${escapeHTML(data.formId)}">
                <i class="fa-solid fa-file-lines"></i> ${escapeHTML(data.formName)} 
                ${unhandledCount > 0 ? `<div class="unHandled_requests">${unhandledCount}</div>` : ""}
              </li>`;
        });
        
        this.DOM.submenu.innerHTML = form_items;
        this.HandleSideBarEvent();
        const firstItem = this.DOM.submenu.querySelector(".handled_notification_submenu_item");
        if (firstItem) {
            firstItem.click();
        } else {
            this.DOM.noRequestTitle.classList.remove("hide");
            this.DOM.notificationsBox.style.display = "none";
        }
    }

    HandleSideBarEvent() {
        const items = this.DOM.submenu.querySelectorAll(".handled_notification_submenu_item");
        items.forEach(ele => {
            ele.onclick = () => {
                items.forEach(e => e.classList.remove("active"));
                ele.classList.add("active");
                
                this.current_formId = ele.dataset.formid;
                this.current_form_config = this.form_configs.find(c => c.formId === this.current_formId);
                const currentData = this.data.forms_request[this.current_form_config.formName];

                if(!currentData || currentData.length === 0) {
                    this.DOM.noRequestTitle.classList.remove("hide");
                    this.DOM.notificationsBox.style.display = "none";
                    return;
                } else {
                    this.DOM.noRequestTitle.classList.add("hide");
                    this.DOM.notificationsBox.style.display = "block";
                }

                this.showed_data = [...currentData];
                this.state.filter_keys = this.current_form_config.config.filterKeys;
                this.state.filters = Object.fromEntries(this.state.filter_keys.map(key => [key, new Set()]));
                
                this.RenderFilterItem();
                this.HandleFilterBar();
                this.ChangeSortState("newest");
            }
        });
    }

    HandleFilterBarEvent() {
        const selectWrappers = this.DOM.filterLeft.querySelectorAll(".handled_notification_select-wrapper");

        selectWrappers.forEach(ele => {
            const Dropdown = ele.querySelector(".handled_notification_custom-dropdown");
            const Toggle = Dropdown.querySelector(".handled_notification_dropdown-toggle");
            const Menu = Dropdown.querySelector(".handled_notification_dropdown-menu");
            const clearBtn = ele.querySelector(".handled_notification_clear-filter");
            const options = Menu.querySelectorAll("input");
            const DropdownKey = Dropdown.dataset.key;

            options.forEach(opt => {
                opt.onchange = () => {
                    if(opt.checked) {
                        this.AddFilterState(DropdownKey, opt.value);
                    } else {
                        this.RemoveFilterState(DropdownKey, opt.value);
                    }
                }
            });
    
            Toggle.addEventListener("click", () => {
                console.log("toggle")
                Menu.style.display = (Menu.style.display === "block") ? "none" : "block";
            });

            clearBtn.onclick = () => {
                this.state.filters[DropdownKey].clear();
                this.RenderFilterItem();
                this.ChangeShowData();
                options.forEach(opt => opt.checked = false);
            }
        });

        // --- Sort by Dropdown ---
        const sortToggle = this.DOM.sortDropdown.querySelector(".handled_notification_sort-toggle");
        const sortMenu = this.DOM.sortDropdown.querySelector(".handled_notification_sort-menu");
        const sortOptions = this.DOM.sortDropdown.querySelectorAll(".handled_notification_sort-option");

        sortToggle.onclick = () => {
            sortMenu.style.display = (sortMenu.style.display === "block") ? "none" : "block";
        };

        this.DOM.sortDropdown.onblur = () => {
            setTimeout(() => sortMenu.style.display = "none", 150); // delay ngắn để kịp click option
        };

        sortOptions.forEach(option => {
            option.onclick = () => {
                sortOptions.forEach(ele => ele.classList.remove("selected"));
                option.classList.add("selected");
                this.ChangeSortState(option.dataset.type);
                sortMenu.style.display = "none";
            };
        });
    }

    HandleActionState(state = "no_action") {
        // Reset check type
        if (window.mobileCheck()) {
            $$(".handled_notification_mobile_item").forEach(e => e.dataset.checktype = "none");
            $$(".handled_notification-mobile-footer-action").forEach(e => {
                e.dataset.checktype = "none";
                e.classList.toggle("active", state !== "no_action");
            });
        } else {
            $$(".handled_notification_table-row").forEach(e => e.dataset.checktype = "none");
        }

        switch(state) {
            case "delete_all":
                const selector = window.mobileCheck() ? ".handled_notification_mobile_item" : ".handled_notification_table-row";
                const actionBtns = $$(".handled_notification-mobile-footer-action")
                const items = $$(selector);
                if (this.DOM.deleteAllBtn.classList.contains("active")) {
                    this.DOM.deleteAllBtn.classList.remove("active");
                    
                    actionBtns.forEach(e => {
                        e.dataset.checktype = "none";
                        e.classList.remove("active");
                    });

                    items.forEach(item => {
                        item.dataset.checktype = "none";
                    });
                } else {
                    this.DOM.deleteAllBtn.classList.add("active");
                    
                    actionBtns.forEach(e => {
                        e.dataset.checktype = "delete";
                        e.classList.add("active");
                    });

                    items.forEach(item => {
                        item.dataset.checktype = "delete";
                    });
                }
                this.DOM.deleteBtn.classList.remove("active");
                break;
            case "delete":
                this.DOM.deleteBtn.classList.toggle("active");
                this.DOM.deleteAllBtn.classList.remove("active");
                break;
            default:
                this.DOM.deleteAllBtn.classList.remove("active");
                this.DOM.deleteBtn.classList.remove("active");
                break;
        }

        const isActive = this.DOM.deleteAllBtn.classList.contains("active") || this.DOM.deleteBtn.classList.contains("active");
        this.DOM.confirmBtn.classList.toggle("active", isActive);
    }

    HandleFilterBar() {
        const { filterKeys } = this.current_form_config.config;
        let select_wrappers = ``;
        
        filterKeys.forEach(key => {
            const filterKeyValues = new Set();
            this.data.forms_request[this.current_form_config.formName].forEach(request => {
                const value = this.GetValueByHeader(request, key);
                if (value) filterKeyValues.add(value);
            });

            select_wrappers += `
                <div class="handled_notification_select-wrapper">
                    <div class="handled_notification_custom-dropdown" data-key="${escapeHTML(key)}" tabindex="0">
                        <button class="handled_notification_dropdown-toggle">${escapeHTML(key)} ▾</button>
                        <div class="handled_notification_dropdown-menu">`;
            for(const item of filterKeyValues) {
                const safeItem = escapeHTML(item);
                const safeKey = escapeHTML(key);
                select_wrappers += `<label><input type="checkbox" value="${safeItem}" data-key="${safeKey}"> ${safeItem}</label>`;
            } 
            select_wrappers += `</div></div><div class="handled_notification_clear-filter" data-key="${escapeHTML(key)}">Clear</div></div>`;
        });

        this.DOM.filterLeft.innerHTML = select_wrappers;
        this.HandleFilterBarEvent();
    }

    FindHeaderIndex(request, target) {
        return request.submitData.headerData.findIndex(e => e === target);
    }

    GetValueByHeader(request, target) {
        return request.submitData.rowData[this.FindHeaderIndex(request, target)];
    }

    ChangeSortState(type) {
        this.state.sort_type = type;
        const timeHeader = this.current_form_config.config.convertedHeader.fixedHeader.time;
        
        this.showed_data.sort((a, b) => {
            const timeA = ParseDateTime(this.GetValueByHeader(a, timeHeader));
            const timeB = ParseDateTime(this.GetValueByHeader(b, timeHeader));
            return type === "newest" ? timeB - timeA : timeA - timeB;
        });

        this.Render();
    }

    // Tối ưu thuật toán lọc, loại bỏ eval/new Function
    ChangeShowData() {
        const allRequest = this.data.forms_request[this.current_form_config.formName];
        
        const isFilterEmpty = this.state.filter_keys.every(key => this.state.filters[key].size === 0);

        if (isFilterEmpty) {
            this.showed_data = [...allRequest];
        } else {
            this.showed_data = allRequest.filter(request => {
                // Return true nếu data pass qua TẤT CẢ các keys đang chọn (AND logic cho keys, OR logic cho values)
                return this.state.filter_keys.every(key => {
                    const activeFilters = this.state.filters[key];
                    if (activeFilters.size === 0) return true; 
                    
                    const value = this.GetValueByHeader(request, key);
                    return activeFilters.has(value);
                });
            });
        }

        this.ChangeSortState(this.state.sort_type); // Sắp xếp lại theo state hiện tại
        
        // this.Render();
    }

    FindFilterCheckbox(key, value) {
        return Array.from(this.DOM.filterLeft.querySelectorAll('input[type="checkbox"]'))
            .find(cb => cb.dataset.key === key && cb.value === value);
    }

    AddFilterState(key, value) {
        this.state.filters[key].add(value);
        this.ChangeShowData();
        this.RenderFilterItem();
        
        const checkbox = this.FindFilterCheckbox(key, value);
        if (checkbox) checkbox.checked = true;
    }

    RemoveFilterState(key, value) {
        this.state.filters[key].delete(value);
        this.ChangeShowData();
        this.RenderFilterItem();
        
        const checkbox = this.FindFilterCheckbox(key, value);
        if (checkbox) checkbox.checked = false;
    }

    RenderFilterItem() {
        let newFilting_bar = ``;
        this.state.filter_keys.forEach(key => {
            if (this.state.filters[key].size > 0) {
                newFilting_bar += `<div class="handled_notification_filting-box" data-key="${escapeHTML(key)}"><span class="highlight">Filtering by:</span>`;
                Array.from(this.state.filters[key]).forEach(item => {
                    newFilting_bar += `<div class="handled_notification_filting_item" data-value="${escapeHTML(item)}" data-key="${escapeHTML(key)}">${escapeHTML(item)} <i class="fa-solid fa-xmark"></i></div>`;
                });
                newFilting_bar += `</div>`;
            }
        });
        
        this.DOM.filtingBar.innerHTML = newFilting_bar;
        
        this.DOM.filtingBar.querySelectorAll('.handled_notification_filting_item').forEach(ele => {
            ele.onclick = () => this.RemoveFilterState(ele.dataset.key, ele.dataset.value);
        });
    }

    AddHistoryElement(device = "pc", data, index) {
        const latestHistory = (Array.isArray(data.history) && data.history.length > 0)
            ? data.history[0]
            : { executor: "N/A", note: "Không có ghi chú", time: null };
        const { executor, note, time } = latestHistory;
        if(device === "pc") {
            // 1. Tạo hàng (tr)
            const trDetail = document.createElement('tr');
            trDetail.classList.add('history-detail-row', `row_${index}`);

            // 2. Tạo ô (td)
            const tdDetail = document.createElement('td');
            tdDetail.setAttribute('colspan', '5');
            tdDetail.classList.add('history-detail-cell');

            // 3. Tạo khung bọc (container)
            const historyContainer = document.createElement('div');
            historyContainer.classList.add('history-container');

            // 4. Tạo tiêu đề (h4)
            const historyTitle = document.createElement('h4');
            historyTitle.classList.add('history-title');
            historyTitle.textContent = 'Lịch sử xử lý';

            // 5. Tạo card chứa thông tin log
            const historyCard = document.createElement('div');
            historyCard.classList.add('history-card');

            // 6. Tạo phần nội dung bên trái của card
            const cardContent = document.createElement('div');
            cardContent.classList.add('history-card-content');

            // 7. Tạo phần header của card (chứa user và status)
            const cardHeader = document.createElement('div');
            cardHeader.classList.add('history-card-header');

            const historyUser = document.createElement('span');
            historyUser.classList.add('history-user');
            historyUser.textContent = executor;

            const historyStatus = document.createElement('span');
            historyStatus.classList.add('history-status', 'history-status--completed');
            historyStatus.textContent = 'HOÀN THÀNH';

            // Gắn user và status vào card header
            cardHeader.appendChild(historyUser);
            cardHeader.appendChild(historyStatus);

            // 8. Tạo comment
            const historyComment = document.createElement('span');
            historyComment.classList.add('history-comment');
            historyComment.textContent = note;

            // Gắn header và comment vào phần nội dung bên trái card
            cardContent.appendChild(cardHeader);
            cardContent.appendChild(historyComment);

            // 9. Tạo ngày tháng bên phải card
            const historyDate = document.createElement('div');
            historyDate.classList.add('history-date');
            historyDate.textContent = TimeAgoUTC(time);

            // 10. Lắp ráp card
            historyCard.appendChild(cardContent);
            historyCard.appendChild(historyDate);

            // 11. Lắp ráp toàn bộ vào container và hàng
            historyContainer.appendChild(historyTitle);
            historyContainer.appendChild(historyCard);
            tdDetail.appendChild(historyContainer);
            trDetail.appendChild(tdDetail);

            return trDetail
        } else if(device === "mobile") {
            // 1. Tạo phần tử cha ngoài cùng: .mobile_history-section
            const historySection = document.createElement('div');
            historySection.className = 'mobile_history-section';

            // 2. Tạo tiêu đề: .mobile_history-title
            const historyTitle = document.createElement('div');
            historyTitle.className = 'mobile_history-title';
            historyTitle.textContent = 'Lịch sử xử lý';
            historySection.appendChild(historyTitle); // Thêm vào thẻ cha

            // 3. Tạo thẻ bọc card chính: .mobile_history-card
            const historyCard = document.createElement('div');
            historyCard.className = 'mobile_history-card';

            // --- BẮT ĐẦU PHẦN CARD TOP ---
            const cardTop = document.createElement('div');
            cardTop.className = 'mobile_history-card-top';

            // Tạo user span
            const historyUser = document.createElement('span');
            historyUser.className = 'mobile_history-user';
            historyUser.textContent = executor; // Ví dụ: 'NHH'

            // Tạo badge trạng thái
            const statusBadge = document.createElement('span');
            statusBadge.className = 'status-badge status-success';
            statusBadge.textContent = "Hoàn Thành"; // Ví dụ: 'HOÀN THÀNH'

            // Tạo date span
            const historyDate = document.createElement('span');
            historyDate.className = 'mobile_history-date';
            historyDate.textContent = TimeAgoUTC(time); // Ví dụ: '27/06/2026'

            // Gắn 3 phần tử con vào cardTop
            cardTop.appendChild(historyUser);
            cardTop.appendChild(statusBadge);
            cardTop.appendChild(historyDate);
            // --- KẾT THÚC PHẦN CARD TOP ---

            // --- BẮT ĐẦU PHẦN CARD BOTTOM ---
            const cardBottom = document.createElement('div');
            cardBottom.className = 'mobile_history-card-bottom';

            // Tạo ghi chú span
            const historyNote = document.createElement('span');
            historyNote.className = 'mobile_history-note';
            historyNote.textContent = note; // Ví dụ: 'hoàn thành rồi nhớ'

            // Gắn ghi chú vào cardBottom
            cardBottom.appendChild(historyNote);
            // --- KẾT THÚC PHẦN CARD BOTTOM ---

            // Gắn cardTop và cardBottom vào historyCard
            historyCard.appendChild(cardTop);
            historyCard.appendChild(cardBottom);

            // Cuối cùng, gắn historyCard vào historySection
            historySection.appendChild(historyCard);

            // Trả về phần tử DOM hoàn chỉnh để bạn append đi đâu tùy ý
            return historySection;
        }
    }

    RenderMobile() {
        this.DOM.notificationMobile.innerHTML = "";
        if (!this.showed_data || this.showed_data.length === 0) return;

        const fragment = document.createDocumentFragment();

        this.showed_data.forEach((data, i) => {
            const { headerData, rowData } = data.submitData;
            const { fixedHeader, laybelHeader } = this.current_form_config.config.convertedHeader;

            const container = document.createElement("div");
            container.className = "handled_notification_mobile_item";
            container.dataset.checktype = "none";
            container.dataset.id = data.id;

            // --- Header HTML ---
            const headerStr = `
                <div class="handled_notification_mobile_item-header">
                    <div class="handled_notification_mobile_item-header-name">${escapeHTML(rowData[headerData.indexOf(fixedHeader.name)] || "")}</div>
                    <div class="handled_notification_mobile_item-header-category">${escapeHTML(rowData[headerData.indexOf(fixedHeader.category)] || "")}</div>
                </div>
                <input hidden type="checkbox" class="handled_notification_detail_checkbox" id="handled_notification_detail_btn_${i}">
                <input hidden type="checkbox" class="handled_notification_history_checkbox" id="handled_notification_history_btn_${i}">
            `;
            container.insertAdjacentHTML('beforeend', headerStr);

            // --- List Items ---
            const ul = document.createElement("ul");
            ul.className = "handled_notification_mobile_item-list";

            laybelHeader.forEach((item, j) => {
                let rawValue = item.laybel === fixedHeader.time 
                    ? TimeAgoUTC(rowData[headerData.indexOf(item.laybel)]) 
                    : rowData[headerData.indexOf(item.laybel)] || "";
                const valueStr = String(rawValue);
                const safeValue = escapeHTML(valueStr);
                const safeKey = escapeHTML(item.key);

                if (valueStr.length > 15) {
                    ul.insertAdjacentHTML('beforeend', `
                        <li class="handled_notification_mobile_item-item">
                            <div class="label">${safeKey}</div>
                            <input hidden type="checkbox" id="row_${i}_${j}">
                            <div tabindex="0" class="value">
                                <label for="row_${i}_${j}" class="default_value need_extend">${escapeHTML(valueStr.slice(0, 13))}...</label>
                                <label for="row_${i}_${j}" class="extend_value">${safeValue}</label>
                            </div>
                        </li>
                    `);
                } else {
                    ul.insertAdjacentHTML('beforeend', `
                        <li class="handled_notification_mobile_item-item">
                            <div class="label">${safeKey}</div>
                            <label class="value">${safeValue}</label>
                        </li>
                    `);
                }
            });
            container.appendChild(ul);
            
            // --- Footer ---
            container.insertAdjacentHTML('beforeend', `
                <div class="handled_notification-mobile-footer">
                <label for="handled_notification_detail_btn_${i}" class="handled_notification-mobile-footer-detail">Chi tiết <i class="fa-solid fa-angle-down"></i></label>
                <label for="handled_notification_history_btn_${i}" class="handled_notification_history_btn"><i class="fa-solid fa-clock-rotate-left"></i></label>
                <div class="handled_notification-mobile-footer-action" data-checktype="none">đánh dấu</div>
                </div>
            `);
            container.appendChild(this.AddHistoryElement("mobile", data, i));

            fragment.appendChild(container);
        });

        this.DOM.notificationMobile.appendChild(fragment);
    }

    RenderPC() {
        this.DOM.notificationPc.innerHTML = "";
        if (!this.showed_data || this.showed_data.length === 0) return;

        const laybelHeader = this.current_form_config.config.convertedHeader.laybelHeader;
        const timeHeader = this.current_form_config.config.convertedHeader.fixedHeader.time;

        const table = document.createElement("table");
        table.className = "handled_notification_table";

        // Thead
        const headHtml = `<thead><tr>${laybelHeader.map(h => `<th class="handled_notification_table-heading" style="width: ${escapeHTML(h.range || 'auto')}">${escapeHTML(h.key)}</th>`).join('')}</tr></thead>`;
        table.insertAdjacentHTML('beforeend', headHtml);

        // Tbody (Sử dụng Fragment để tăng tốc)
        const tbody = document.createElement("tbody");
        const fragment = document.createDocumentFragment();

        this.showed_data.forEach((data, index) => {
            const row = document.createElement("tr");
            row.className = "handled_notification_table-row";
            row.dataset.checktype = "none";
            row.dataset.id = data.id;

            let rowHtml = ``;
            laybelHeader.forEach(header => {
                const val = data.submitData.rowData[data.submitData.headerData.indexOf(header.laybel)] || "";
                const displayVal = header.laybel === timeHeader ? TimeAgoUTC(val) : val;
                rowHtml += `<td>${escapeHTML(displayVal)}</td>`;
            });
            rowHtml += `<td colspan="0" class="handled_notification_table-row_history row_${index}"><i class="fa-solid fa-clock-rotate-left"></i></td>`
            row.innerHTML = rowHtml;
            fragment.appendChild(row);
            fragment.appendChild(this.AddHistoryElement("pc", data, index));
        });

        tbody.appendChild(fragment);
        table.appendChild(tbody);
        this.DOM.notificationPc.appendChild(table);

        // history event
        $$(".handled_notification_table-row_history").forEach((element, i) => {
            element.onclick = e => {
                e.preventDefault()
                $(`.history-detail-row.row_${i}`).classList.toggle("open")
            }
        })
    }

    Render() {
        if (window.mobileCheck()) {
            this.RenderMobile();
            this.DOM.notificationPc.style.display = 'none';
            this.DOM.notificationMobile.style.display = 'block';
        } else {
            this.RenderPC();
            this.DOM.notificationPc.style.display = 'block';
            this.DOM.notificationMobile.style.display = 'none';
        }
        
        // Reset trạng thái xử lý sau mỗi lần render
        this.HandleActionState("no_action"); 
    }
}