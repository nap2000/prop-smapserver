/*
This file is part of SMAP.

SMAP is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

SMAP is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

*/

var gWait = 0;		// This javascript file only
var gCache = {};
var gCacheGroup = {};
var gCacheStatusQuestions = {};
var gCacheKeys = {};
var gEligibleUser;
var gSelectedOversightQuestion;
var gSelectedOversightSurvey;
var gConversationalSMS;	// Set true if a conversational SMS choice has been added to notification types

import globals from "./globals.js";
import localise from "./localise.js";
import "../libs/bootbox-bootstrap-bridge.js";
import "../libs/bootstrap-datetimepicker-flatpickr-bridge.js";

/*
 * Convert a choice list name into a valid jquery class name
 */
function jq(choiceList) {

	var c;

	c = choiceList.replace( /(:|\.|\[|\]|,)/g, "\\$1" );
	return c;
}


/*
 * ==============================================================
 * Task Functions
 * ==============================================================
 */


function addPendingTask(taskId, assignmentId, status, source) {
	var i,
		duplicate = false,
		assignment;

	assignment = {
		assignment_id: assignmentId,
		assignment_status: status,
		task_id: taskId
	};
	globals.gPendingUpdates.push(assignment);

	if(source === "table") {
		updateMapTaskSelections(taskId, true);
	} else if(source === "map") {
		$('#tasks_table').find('[data-taskid=' + taskId + ']').prop("checked", true).closest('tr').addClass("info");
	}
}

function removePendingTask(taskId, source) {
	var i;
	for (i = 0; i < globals.gPendingUpdates.length; i++) {
		if(globals.gPendingUpdates[i].task_id === taskId) {
			globals.gPendingUpdates.splice(i,1);
			break;
		}
	}
	if(source === "table") {
		updateMapTaskSelections(taskId, false);
	} else if(source === "map") {
		$('#tasks_table').find('[data-taskid=' + taskId + ']').prop("checked", false).closest('tr').removeClass("info");
	}
}

/*
 * ===============================================================
 * Project Functions
 * ===============================================================
 */

/*
 * Update the list of available projects
 * Note when addAll is set to true the list is not used to change the default project
 *   In this case the value of the list should not be set to the default project
 */
function updateProjectList(addAll, projectId, callback, $projectSelect) {

	var i,
		h = [],
		idx = -1,
		updateCurrentProject;

	updateCurrentProject = true;

	if(addAll) {
		h[++idx] = '<option value="0">' + localise.set["c_all"] + '</option>';
		updateCurrentProject = false;
	}
	for(i = 0; i < globals.gProjectList.length; i++) {
		h[++idx] = '<option value="';
		h[++idx] = globals.gProjectList[i].id;
		h[++idx] = '">';
		h[++idx] = htmlEncode(globals.gProjectList[i].name);
		h[++idx] = '</option>';

		if(globals.gProjectList[i].id === projectId) {
			updateCurrentProject = false;   // Don't save the current project if it is already in the list
		}
	}
	$projectSelect.empty().append(h.join(''));

	// If for some reason the user's default project is no longer available then
	//  set the default project to the first project in the list
	//  if the list is empty then set the default project to undefined
	if(updateCurrentProject) {
		if (globals.gProjectList[0]) {
			globals.gCurrentProject = globals.gProjectList[0].id;		// Update the current project id
			globals.gCurrentSurvey = -1;
			globals.gCurrentTaskGroup = undefined;
		} else {
			globals.gCurrentProject = -1;		// Update the current project id
			globals.gCurrentSurvey = -1;
			globals.gCurrentTaskGroup = undefined;
		}

		saveCurrentProject(globals.gCurrentProject,
			globals.gCurrentSurvey,
			globals.gCurrentTaskGroup);
	}

	if(!addAll) {
		$projectSelect.val(globals.gCurrentProject);			// Set the initial project value
		$('#projectId').val(globals.gCurrentProject);			// Set the project value for the hidden field in template upload
	}

	if(typeof callback !== "undefined") {
		callback(globals.gCurrentProject);				// Call the callback with the correct current project
	}
}

/*
 * Get the list of available projects from the server
 */
function getMyProjects(projectId, callback, getAll) {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/myProjectList",
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gProjectList = data;
				updateProjectList(getAll, projectId, callback, $('.project_list'));
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert("Error: Failed to get list of projects: " + err);
				}
			}
		}
	});
}

/*
 * Save the current project id in the user defaults
 */
function saveCurrentProject(projectId, surveyId, taskGroupId) {

	if(surveyId > 0 || projectId > 0 || taskGroupId > 0) {

		var user = {
			current_project_id: projectId,
			current_survey_id: surveyId,
			current_task_group_id: taskGroupId
		};

		var userString = JSON.stringify(user);

		addHourglass();
		$.ajax({
			type: "POST",
			contentType: "application/json",		// uses application/json
			url: "/surveyKPI/user/currentproject",
			cache: false,
			data: userString,
			success: function(data, status) {
				// Do not process a logout
				removeHourglass();
			}, error: function(data, status) {
				// Do not process a logout
				removeHourglass();
			}
		});
	}
}

/*
 * Save the current relationship between survey and surveyGroup
 */
function saveCurrentGroupSurvey(surveyId, gs, fName) {

	if (surveyId > 0) {

		var groupSurvey = {
			sId: surveyId,
			groupIdent: gs,
			fName: fName
		};

		addHourglass();
		$.ajax({
			type: "POST",
			contentType: "application/x-www-form-urlencoded",
			url: "/surveyKPI/user/groupsurvey",
			cache: false,
			data: JSON.stringify(groupSurvey),
			success: function (data, status) {
				removeHourglass();
				handleLogout(data);
			}, error: function (data, status) {
				removeHourglass();
			}
		});
	}
}

/*
 * ===============================================================
 * User Functions
 * ===============================================================
 */

/*
 * Add user details popup to the page
 * Legacy only used with non bootstrap pages - these should be replaced with bootstrap
 */
/*
 * Populate a language select widget
 */
function populateLanguageSelect(sId, $elem) {
	$.getJSON("/surveyKPI/languages/" + sId, function(data) {

		if(handleLogout(data)) {
			$elem.empty();
			$.each(data, function (j, item) {
				$elem.append('<option value="' + item + '">' + htmlEncode(item) + '</option>');
			});
		}
	});
}

/*
 * Populate a pdf select widget
 * Set the template set as the default to be selected
 * If there is no default template and there is a template specified in settings (legacy) then set that as the default
 */
function populatePdfSelect(sId, $elem) {
	var url = "/surveyKPI/surveys/templates/" + sId;
	url += addCacheBuster(url);

	$.getJSON(url, function(data) {

		if(handleLogout(data)) {
			var defaultTemplateId,
				fromSettingsTemplateId;

			$elem.empty();
			$elem.append('<option value="-2">' + localise.set["c_auto"] + '</option>');
			$elem.append('<option value="-1">' + localise.set["c_none"] + '</option>');
			$.each(data, function (j, item) {
				if (item.default_template) {
					defaultTemplateId = item.id;
				} else if (item.fromSettings) {
					fromSettingsTemplateId = item.id;
				}
				$elem.append('<option value="' + item.id + '">' + htmlEncode(item.name) + '</option>');
			});
			if (typeof defaultTemplateId !== "undefined") {
				$elem.val(defaultTemplateId);
			} else if (typeof fromSettingsTemplateId !== "undefined") {
				$elem.val(fromSettingsTemplateId)
			} else {
				$elem.val(-2);		// Set to auto
			}
		}

	});
}

/*
 * Add user details popup to the page
 */
function addUserDetailsPopupBootstrap4() {
	var	h =[],
		idx = -1;

	h[++idx] = '<div id="modify_me_popup" class="modal fade" tabindex="-1" role="dialog" aria-labelledby="modifyMeLabel" aria-hidden="true" data-bs-backdrop="static">';
	h[++idx] = '<div class="modal-dialog modal-lg">';
	h[++idx] = '<div class="modal-content">';
	h[++idx] = '<div class="modal-header">';
	h[++idx] = '<h4 class="modal-title lang" id="modifyMeLabel" data-lang="m_user_profile">User</h4>';
	h[++idx] = '<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>';
	h[++idx] = '</div>';    // modal-headers

	h[++idx] = '<div class="modal-body">';
	h[++idx] = '<form role="form" id="me_edit_form">';
	h[++idx] = '<div class="form-group row">';
	h[++idx] = '<label for="me_name" class="col-sm-2 control-label">';
	h[++idx] = localise.set["c_name"];
	h[++idx] = '</label>';
	h[++idx] = '<div class="col-sm-10">';
	h[++idx] = '<input type="text" id="me_name" required class="form-control">';
	h[++idx] = '</div>';
	h[++idx] = '</div>';

	h[++idx] = '<div class="form-group row">';
	h[++idx] = '<label for="me_language" class="col-sm-2 control-label">';
	h[++idx] = localise.set["c_lang"];
	h[++idx] = '</label>';
	h[++idx] = '<div class="col-sm-10">';
	h[++idx] = '<select id="me_language" class="language_select form-select"></select>';
	h[++idx] = '</div>';
	h[++idx] = '</div>';

	h[++idx] = '<div class="form-group row">';
	h[++idx] = '<label for="me_email" class="col-sm-2 control-label">';
	h[++idx] = localise.set["c_email"];
	h[++idx] = '</label>';
	h[++idx] = '<div class="col-sm-10">';
	h[++idx] = '<input type="email" class="form-control" id="me_email"';
	h[++idx] = ' placeholder="Enter email"';
	h[++idx] = ' pattern="^[_A-Za-z0-9+\\-]+(\\.[_A-Za-z0-9\\-]+)*@[A-Za-z0-9\\-]+(\\.[A-Za-z0-9]+)*(\\.[A-Za-z]{2,})$">';
	h[++idx] = '</div>';
	h[++idx] = '</div>';

	h[++idx] = '<div class="form-group row">';
	h[++idx] = '<label for="me_organisation" class="col-sm-2 control-label">';
	h[++idx] = localise.set["c_org"];
	h[++idx] = '</label>';
	h[++idx] = '<div class="col-sm-10">';
	h[++idx] = '<select id="me_organisation" class="organisation_select form-select"></select>';
	h[++idx] = '</div>';
	h[++idx] = '</div>';

	h[++idx] = '<div class="form-group row">';
	h[++idx] = '<label for="me_enterprise" class="col-sm-2 control-label">';
	h[++idx] = localise.set["c_ent"];
	h[++idx] = '</label>';
	h[++idx] = '<div class="col-sm-10">';
	h[++idx] = '<div id="me_enterprise" class="form-control"></div>';
	h[++idx] = '</div>';
	h[++idx] = '</div>';

	h[++idx] = '<div class="form-group row">';
	h[++idx] = '<label for="u_tz" class="col-sm-2 control-label">';
	h[++idx] = localise.set["c_tz"];
	h[++idx] = '</label>';
	h[++idx] = '<div class="col-sm-10">';
	h[++idx] = '<select class="form-select timezone_select" id="u_tz"></select>';
	h[++idx] = '</div>';
	h[++idx] = '</div>';
	
	h[++idx] = '<div id="me_alert" class="alert d-none text-wrap text-break" role="alert"></div>';
	h[++idx] = '</form>';
	h[++idx] = '</div>';    // modal body

	h[++idx] = '<div class="modal-footer">';
	h[++idx] = '<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">';
	h[++idx] = localise.set["c_close"];
	h[++idx] = '</button>';

	h[++idx] = '<button id="userProfileSave" type="button" class="btn btn-primary">';
	h[++idx] = localise.set["c_save"];
	h[++idx] = '</button>';
	h[++idx] = '</div>';    // modal - footer
	h[++idx] = '</div>';        // modal - content
	h[++idx] = '</div>';            // modal - dialog
	h[++idx] = '</div>';                // popup

	$(document.body).append(h.join(''));

	enableUserProfileBS();
}

/*
 * Add user details popup to the page
 */
function addApiKeyPopup() {
	var	h =[],
		idx = -1;

	h[++idx] = '<div id="api_key_popup" class="modal fade" tabindex="-1" role="dialog" aria-labelledby="apiKeyLabel" aria-hidden="true">';
	h[++idx] = '<div class="modal-dialog modal-lg">';
	h[++idx] = '<div class="modal-content">';
	h[++idx] = '<div class="modal-header">';
	h[++idx] = '<h4 class="modal-title lang" id="apiKeyLabel" data-lang="c_ak"></h4>';
	h[++idx] = '<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>';
	h[++idx] = '</div>';    // modal-headers

	h[++idx] = '<div class="modal-body">';

	// The value of a newly created token.  Hidden until there is one to show, because
	// the server only ever returns it once - it stores a hash and cannot show it again.
	h[++idx] = '<div id="newTokenPanel" class="alert alert-warning" style="display:none;">';
	h[++idx] = '<p class="mb-2">' + localise.set["c_tok_once"] + '</p>';
	h[++idx] = '<div class="input-group">';
	h[++idx] = '<input type="text" id="apiKey" class="form-control" readOnly>';
	h[++idx] = '<button id="copyKey" type="button" class="btn btn-secondary has_tt" title="' + localise.set["c_ck"] + '">';
	h[++idx] = localise.set["c_ck"];
	h[++idx] = '</button>';
	h[++idx] = '</div>';
	h[++idx] = '</div>';

	// Create
	h[++idx] = '<form class="row gx-2 gy-2 align-items-end mb-3">';
	h[++idx] = '<div class="col-sm-6">';
	h[++idx] = '<label for="tokenName" class="form-label">' + localise.set["c_tok_name"] + '</label>';
	h[++idx] = '<input type="text" id="tokenName" class="form-control" maxlength="60">';
	h[++idx] = '</div>';
	h[++idx] = '<div class="col-sm-3">';
	h[++idx] = '<label for="tokenExpiry" class="form-label">' + localise.set["c_tok_expires"] + '</label>';
	h[++idx] = '<select id="tokenExpiry" class="form-select">';
	h[++idx] = '<option value="90">90</option>';
	h[++idx] = '<option value="365">365</option>';
	h[++idx] = '<option value="0">' + localise.set["c_tok_never"] + '</option>';
	h[++idx] = '</select>';
	h[++idx] = '</div>';
	h[++idx] = '<div class="col-sm-3">';
	h[++idx] = '<button id="getKey" type="button" class="btn btn-primary w-100">';
	h[++idx] = localise.set["c_gak"];
	h[++idx] = '</button>';
	h[++idx] = '</div>';
	h[++idx] = '</form>';

	// Existing tokens
	h[++idx] = '<div class="table-responsive">';
	h[++idx] = '<table class="table table-sm">';
	h[++idx] = '<thead><tr>';
	h[++idx] = '<th>' + localise.set["c_tok_name"] + '</th>';
	h[++idx] = '<th>' + localise.set["c_ak"] + '</th>';
	h[++idx] = '<th>' + localise.set["c_created"] + '</th>';
	h[++idx] = '<th>' + localise.set["c_tok_expires"] + '</th>';
	h[++idx] = '<th>' + localise.set["c_tok_used"] + '</th>';
	h[++idx] = '<th><span class="visually-hidden">' + localise.set["c_action"] + '</span></th>';
	h[++idx] = '</tr></thead>';
	h[++idx] = '<tbody id="tokenList"></tbody>';
	h[++idx] = '</table>';
	h[++idx] = '</div>';

	h[++idx] = '</div>';

	h[++idx] = '<div class="modal-footer">';
	h[++idx] = '<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">';
	h[++idx] = localise.set["c_close"];
	h[++idx] = '</button>';

	h[++idx] = '</div>';    // modal - footer
	h[++idx] = '</div>';        // modal - content
	h[++idx] = '</div>';            // modal - dialog
	h[++idx] = '</div>';                // popup

	$(document.body).append(h.join(''));

	enableApiKeyPopup();
}


/*
 * Update the user details on the page
 */
function updateUserDetails(data, getOrganisationsFn, getEnterprisesFn, getServerDetailsFn) {

	var groups = data.groups,
		i,
		bootstrap_enabled = (typeof $().modal == 'function');

	if(data.language && data.language !== gUserLocale) {
		try {
			localStorage.setItem('user_locale', data.language);  // Write to storage may be disabled
			location.reload();
		} catch (e) {

		}

	} else if(data.o_id != globals.gOrgId) {
		location.reload();
	}

	globals.gLoggedInUser = data;
	globals.gOrgId = data.o_id;

	// Save the organisation name for the logon screen
	try {
		localStorage.setItem('org_name', data.organisation_name);
	} catch (e) {

	}

	if(bootstrap_enabled) {

		$('#modify_me_popup').on('show.bs.modal', function (event) {
			var $this = $(this)
			$this.find('.modal-title').text(data.ident + "@" + data.organisation_name)

			$("#me_alert").hide();

			$('#me_edit_form')[0].reset();
			$('#reset_me_password_fields').removeClass('d-none').show();
			$('#password_me_fields').hide();
			addLanguageOptions($('#me_language'), data.language);
			addOrganisationOptions($('.organisation_select'), data.o_id, data.orgs);
			$('#me_name').val(data.name);
			$('#me_email').val(data.email);
			$('#me_enterprise').text(globals.gEnterpriseName);
			$('#u_tz').val(globals.gTimezone);

			$(".navbar-collapse").removeClass("show");	// Remove drop down menu
		});


	} else {
		$('#username').text(data.name).button({ label: htmlEncode(data.name),
			icons: { primary: "ui-icon-person" }}).off().click(function(){
			$('#me_edit_form')[0].reset();

			$('#reset_me_password_fields').removeClass('d-none').show();
			$('#password_me_fields').hide();
			addLanguageOptions($('#me_language'), data.language);
			addOrganisationOptions($('.organisation_select'), data.o_id, data.orgs);
			$('#me_name').val(data.name);
			$('#me_email').val(data.email);
			$('#me_enterprise').text(globals.gEnterpriseName);
			$('#u_tz').val(globals.gTimezone);

			$('#modify_me_popup').dialog("option", "title", htmlEncode(data.name + "@" + data.organisation_name));
			$('#modify_me_popup').dialog("open");
		});
	}

	/*
	 * Show restricted functions
	 */
	if(groups) {
		for(i = 0; i < groups.length; i++) {
			if(groups[i].id === globals.GROUP_ADMIN) {
				globals.gIsAdministrator = true;

                if(data.billing_enabled) {
                    globals.gOrgBillingData = true;
                }

			} else if(groups[i].id === globals.GROUP_ORG_ADMIN) {
				globals.gIsOrgAdministrator = true;
				globals.gBillingData = true;

			} else if(groups[i].id === globals.GROUP_SECURITY) {
				globals.gIsSecurityAdministrator = true;

			} else if(groups[i].id === globals.GROUP_ENTERPRISE) {
                globals.gIsEnterpriseAdministrator = true;
				globals.gBillingData = true;

            } else if(groups[i].id === globals.GROUP_LINKAGES) {
				globals.gIsLinkFollower = true;

			} else if(groups[i].id === globals.GROUP_ANALYST) {
				globals.gIsAnalyst = true;

			} else if(groups[i].id === globals.GROUP_MANAGE) {
				globals.gIsManage = true;

			} else if(groups[i].id === globals.GROUP_ENUM) {
				globals.gIsEnum = true;

			} else if(groups[i].id === globals.GROUP_VIEW_DATA) {
                globals.gViewData = true;

            } else if(groups[i].id === globals.GROUP_MANAGE_TASKS) {
				globals.gManageTasks = true;

			} else if(groups[i].id === globals.GROUP_OWNER) {
                globals.gIsServerOwner = true;

            } else if(groups[i].id === globals.GROUP_CONSOLE_ADMIN) {
				globals.gIsConsoleAdmin = true;
			} else if(groups[i].id === globals.GROUP_DPO) {
				globals.gIsDpo = true;
			} else if(groups[i].id === globals.GROUP_MCP_ACCESS) {
				globals.gIsMcp = true;
			} else if(groups[i].id === globals.GROUP_TEMPLATE_SUBMIT) {
				globals.gIsTemplateSubmit = true;
			}
		}
	}

	// Only show items relevant to a user
	$('.restrict_role').hide();
	if(globals.gIsEnum) {
		$('.enum_role').removeClass('d-none').show();
	}
	if(globals.gIsAnalyst) {
		$('.analyst_role').removeClass('d-none').show();
	}
	if(globals.gViewData) {
		$('.data_role').removeClass('d-none').show();
	}
	if(globals.gManageTasks) {
		$('.task_role').show();
	}
	if(globals.gIsAdministrator) {
		$('.admin_role').removeClass('d-none').show();
		$('.not_admin_role').hide();		// Offered to others in place of something administrators have
	}
	if(globals.gIsManage) {
		$('.manage_role').removeClass('d-none').show();
	}
	if(globals.gIsSecurityAdministrator) {
		$('.security_role').removeClass('d-none').show();
	}
	if(globals.gIsOrgAdministrator) {  // Admins can see their personal organisations
		$('.org_role').removeClass('d-none').show();
	}
	if(globals.gIsOrgAdministrator || globals.gIsAdministrator) {  // Admins can see their personal organisations
		if(typeof getOrganisationsFn === "function") {
			getOrganisationsFn();
		}
	}
	if(globals.gIsEnterpriseAdministrator) {
		$('.enterprise_role').removeClass('d-none').show();
		if(typeof getEnterprisesFn === "function") {
			getEnterprisesFn();
		}
	}
	if(globals.gIsServerOwner) {
		$('.owner_role').removeClass('d-none').show();
		if(typeof getServerDetailsFn === "function") {
			getServerDetailsFn();
		}
	}
	if(globals.gIsDpo) {
		$('.dpo_role').removeClass('d-none').show();
	}
	if(globals.gIsMcp) {
		$('.mcp_role').removeClass('d-none').show();
	}

	if(globals.gTraining) {
		$('#train_link').prop("href", globals.gTraining);
		$('#m_training').removeClass('d-none').show();
	}

	//TODO set logic for enabling disabling billing
	if(isBusinessServer() && (globals.gBillingData || globals.gOrgBillingData)) {
		$('.billing_role').removeClass('d-none').show();
	}

	// Other conditional elements
	if(globals.gSendTrail === 'off') {
		$('.user_trail').hide();
	}

	// 	Customer configurable details - the configurable part is TODO
	$('#my_name').val(data.name);			// Add the name to the configurable list

	if(data.settings) {
		var userDetails = JSON.parse(data.settings);
		$('#my_title').val(userDetails.title);
		$('#my_license').val(userDetails.license);
		$('#my_signature').attr("src", "/surveyKPI/file/" + data.signature + "/users?type=sig");
	}

	// Add the core modules that are not in every page's menu, the external modules this user can open,
	// then hide the modules an administrator has hidden from this user
	addIngestModule();
	addExternalModules();
	hideModules(data.hidden_modules);

	// Hide any menus that have been disabled by custom java scripts
	$('.perm_dis_menu').hide();
}

/*
 * The modules in the Modules menu and the pages they open on.  The same list, with the security groups that give
 * access to each, is in SmapModules.java on the server, keep them in step.
 */
var gModules = [
	{name: "edit", lang: "c_edit", pages: ["/edit.html"]},
	{name: "admin", lang: "m_admin", pages: ["/app/fieldManager/surveyManagement.html"]},
	{name: "webforms", lang: "m_web_forms", pages: ["/app/myWork/index.html"]},
	{name: "console", lang: "m_console", pages: ["/app/tasks/managed_forms.html"]},
	{name: "analysis", lang: "m_analysis", pages: ["/app/fieldAnalysis/index.html"]},
	{name: "workflow", lang: "m_workflow", pages: ["/app/tasks/workflow.html", "/app/tasks/taskManagement.html"]},
	{name: "mailouts", lang: "c_campaigns", pages: ["/app/tasks/campaign.html"]},
	{name: "api", lang: "c_api", pages: ["/app/api.html"]},
	{name: "reports", lang: "m_reports", pages: ["/app/reports.html"]},
	{name: "locations", lang: "m_locations", pages: ["/app/userTrail.html"]},
	{name: "operations", lang: "m_operations", pages: ["/app/operations.html"]},
	{name: "billing", lang: "m_billing", pages: ["/app/fieldManager/billing.html"]},
	{name: "privacy", lang: "m_privacy", pages: ["/app/fieldManager/privacy.html"]},
	{name: "ingest", lang: "m_ingest", pages: ["/app/ingest.html"]}
];

/*
 * The groups that give access to each module, as in SmapModules.java.  An empty list means any user
 */
var gModuleGroups = {
	edit: [1, 2], admin: [1, 2], webforms: [], console: [1, 2, 5], analysis: [2, 7], workflow: [1, 2, 5, 11],
	mailouts: [1, 2], api: [1, 2], reports: [1, 2, 5, 11], locations: [1, 2], operations: [1], billing: [4, 8, 1], privacy: [16],
	ingest: [1, 17]
};

/*
 * True if a user with these security group ids can use the module
 */
function moduleAllowed(name, groupIds) {
	var needs = gModuleGroups[name];
	if(!needs) {
		return false;
	}
	if(needs.length === 0) {
		return true;
	}
	for(var i = 0; i < needs.length; i++) {
		if(groupIds.indexOf(needs[i]) >= 0) {
			return true;
		}
	}
	return false;
}

/*
 * The Ingest module is added to the Modules menu here rather than in each page, for administrators and for
 * people who submit report files
 */
function addIngestModule() {
	var page = "/app/ingest.html";
	if(!(globals.gIsAdministrator || globals.gIsTemplateSubmit) || window.location.pathname === page) {
		return;
	}
	var $menu = $('[aria-labelledby="m_modules"]'),
		$homeBar = $('#logout.nav-item'),
		label = localise.set["m_ingest"] || "Ingest";
	if($menu.length) {
		if($menu.find('a[href="' + page + '"]').length === 0) {
			$('<a class="dropdown-item"></a>').attr('href', page).text(label).appendTo($menu);
		}
	} else if($homeBar.length && $('.navbar-nav a[href="' + page + '"]').length === 0) {
		$('<li class="nav-item"></li>')
			.append($('<a class="nav-link"></a>').attr('href', page).text(label))
			.insertBefore($homeBar);
	}
}

/*
 * External modules are deployed separately from the core but are offered like any other module: in the
 * Modules menu on every page, and in the menu bar on the home page.  The server lists only the running
 * modules that the user's security groups allow.
 */
var gExternalModulesRequested = false;
function addExternalModules() {
	if(gExternalModulesRequested) {
		return;
	}
	gExternalModulesRequested = true;

	$.ajax({
		url: "/surveyKPI/modules",
		dataType: "json",
		cache: false,
		success: function(modules) {
			if(!Array.isArray(modules)) {
				return;
			}
			var $menu = $('[aria-labelledby="m_modules"]'),
				$homeBar = $('#logout.nav-item');

			modules.forEach(function(m) {
				var $link = $('<a></a>').attr('href', m.url).text(m.name);
				if($menu.length) {
					$link.addClass('dropdown-item ext_module').appendTo($menu);
				} else if($homeBar.length) {
					$('<li class="nav-item ext_module"></li>').append($link.addClass('nav-link')).insertBefore($homeBar);
				}
			});
		},
		error: function(xhr, textStatus, err) {
			if(xhr.readyState != 0 && xhr.status != 0) {
				console.log("Error: Failed to get list of external modules: " + err);
			}
		}
	});
}

/*
 * Hide the hidden modules (a comma separated list) in the Modules menu and in the home page's menu bar.
 * This only changes the menus, what a user can reach is set by their security groups.
 */
function hideModules(hidden) {
	var names = (hidden || "").split(",").map(function(m) { return m.trim(); }).filter(function(m) { return m.length > 0; });
	if(names.length === 0) {
		return;
	}
	var pages = [];
	gModules.forEach(function(m) {
		if(names.indexOf(m.name) >= 0) {
			pages = pages.concat(m.pages);
		}
	});
	$('[aria-labelledby="m_modules"] a[href], .navbar-nav > li.nav-item > a[href]').each(function() {
		var href = $(this).attr('href').split('?')[0].split('#')[0];
		if(pages.indexOf(href) >= 0) {
			var $item = $(this).closest('.navbar-nav > li.nav-item');
			if(!$item.length || $(this).closest('.dropdown-menu').length) {
				$item = $(this);
			}
			$item.addClass('module_hidden d-none').hide();
		}
	});
}

/*
 * Each language is named in its own language, whatever the current locale, so that
 * someone who cannot read the current language can still find their own.
 */
function addLanguageOptions($elem, current) {

	var h = [],
		idx = -1,
		i,
		languages = [
			{ locale: "ar", name: "العربية" },
			{ locale: "en", name: "English" },
			{ locale: "es", name: "Español" },
			{ locale: "fr", name: "Français" },
			{ locale: "hi", name: "हिन्दी" },
			{ locale: "pt", name: "Português" },
			{ locale: "uk", name: "Українська" }
		];

	for(i = 0; i < languages.length; i++) {
		h[++idx] = '<option value="';
		h[++idx] = languages[i].locale;
		h[++idx] = '" lang="';
		h[++idx] = languages[i].locale;
		h[++idx] = '">';
		h[++idx] = htmlEncode(languages[i].name);
		h[++idx] = '</option>';
	}
	$elem.html(h.join(''));
	if(current) {
		$elem.val(current);
	} else {
		$elem.val("en");
	}
}

function addOrganisationOptions($elem, current, orgs) {

	var h = [],
		idx = -1,
		i;

	for(i = 0; i < orgs.length; i++) {
		h[++idx] = '<option value="';
		h[++idx] = orgs[i].id;
		h[++idx] = '">';
		h[++idx] = htmlEncode(orgs[i].name);
		h[++idx] = '</option>';
	}
	$elem.html(h.join(''));
	if(current) {
		$elem.val(current);
	}
}

/*
 * Enable the user profile button
 */
function enableUserProfileBS () {

	$("#modify_me_popup :input").keydown(function() {
		$("#me_alert").hide();
	});

	/*
	 * Save the user profile
	 */
	$('#userProfileSave').click(function() {
		var form = document.getElementById('me_edit_form');
		if(form && !form.checkValidity()) {
			form.reportValidity();
			return false;
		}

		var user = globals.gLoggedInUser;

		user.name = $('#me_name').val();
		user.language = $('#me_language').val();
		user.email = $('#me_email').val();
		if($('#me_password').is(':visible')) {
			user.password = $('#me_password').val();
			if($('#me_password_confirm').val() !== user.password) {
				user.password = undefined;
				$('#me_alert').removeClass('alert-success d-none').addClass('alert-danger').text(localise.set["msg_pwd_m"]).show();
				$('#me_password').focus();
				return false;
			}
		} else {
			user.password = undefined;
		}

		user.o_id = $('#me_organisation').val();
		if(user.o_id == globals.gOrgId) {
			user.o_id = 0;	// No change
		}

		globals.gTimezone = $('#u_tz').val();
		user.timezone = globals.gTimezone;

		user.current_project_id = 0;	// Tell service to ignore project id and update other details
		user.current_survey_id = 0;
		user.current_task_group_id = 0;

		saveCurrentUser(user, $('#modify_me_popup'));			// Save the updated user details to disk
	});


	// Initialise the reset password checkbox
	$('#reset_me_password').click(function () {
		if($(this).is(':checked')) {
			$('#password_me_fields').removeClass('d-none').show();
		} else {
			$('#password_me_fields').hide();
		}
	});
}

/*
 * Respond to events on the API key popup
 */
function enableApiKeyPopup() {

	/*
	 * Draw the token list.  There is deliberately no way to show the value of an existing
	 * token: the server stores only a hash of it, so a lost token is replaced, not read
	 * back.  The prefix is enough to tell two of them apart.
	 */
	function showTokens(tokens) {
		var h = [],
			idx = -1,
			i,
			t;

		if (!tokens || tokens.length === 0) {
			h[++idx] = '<tr><td colspan="6" class="text-muted">' + localise.set["c_none"] + '</td></tr>';
		} else {
			for (i = 0; i < tokens.length; i++) {
				t = tokens[i];
				h[++idx] = '<tr' + (t.revoked ? ' class="text-muted"' : '') + '>';
				h[++idx] = '<td>' + htmlEncode(t.name || '') + '</td>';
				h[++idx] = '<td><code>' + htmlEncode(t.prefix || '') + '\u2026</code></td>';
				h[++idx] = '<td>' + (t.created || '') + '</td>';
				h[++idx] = '<td>' + (t.expires || localise.set["c_tok_never"]) + '</td>';
				h[++idx] = '<td>' + (t.last_used || localise.set["c_none"]) + '</td>';
				h[++idx] = '<td class="text-end">';
				if (t.revoked) {
					h[++idx] = '<span class="badge bg-secondary">' + localise.set["c_tok_revoked"] + '</span>';
				} else {
					h[++idx] = '<button type="button" class="btn btn-sm btn-danger revoke_token" data-id="' +
						t.id + '">' + localise.set["c_tok_revoke"] + '</button>';
				}
				h[++idx] = '</td>';
				h[++idx] = '</tr>';
			}
		}
		$('#tokenList').empty().append(h.join(''));
	}

	function getTokens() {
		addHourglass();
		$.ajax({
			url: '/surveyKPI/token?scope=api',
			cache: false,
			success: function (data) {
				removeHourglass();
				if (handleLogout(data)) {
					showTokens(data);
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if (handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					}
					alert(err);
					console.log("Error: Failed to get api tokens: " + err);
				}
			}
		});
	}

	$('#api_key_popup').on('show.bs.modal', function (event) {
		// A value shown for a previous create must not survive a reopen
		$('#newTokenPanel').hide();
		$('#apiKey').val("");
		$('#tokenName').val("");
		getTokens();
	});

	/*
	 * Revoke a token
	 */
	$('#tokenList').on("click", ".revoke_token", function () {
		var id = $(this).data("id");
		addHourglass();
		$.ajax({
			type: "DELETE",
			url: '/surveyKPI/token/' + id,
			cache: false,
			success: function (data) {
				removeHourglass();
				if (handleLogout(data)) {
					getTokens();
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if (handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					}
					alert(err);
					console.log("Error: Failed to revoke api token: " + err);
				}
			}
		});
	});

	/*
	 * Create a token.  The value comes back once and is never available again.
	 */
	$('#getKey').on("click", function () {
		var details = {
			scope: "api",
			name: $('#tokenName').val(),
			expiryDays: +$('#tokenExpiry').val()
		};
		addHourglass();
		$.ajax({
			type: "POST",
			cache: false,
			contentType: "application/x-www-form-urlencoded",
			dataType: 'json',
			url: "/surveyKPI/token",
			data: {tokenDetails: JSON.stringify(details)},
			success: function (data) {
				removeHourglass();
				if (handleLogout(data)) {
					$('#apiKey').val(data.auth_token);
					$('#newTokenPanel').show();
					$('#tokenName').val("");
					getTokens();
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if (handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					}
					alert(err);
					console.log("Error: Failed to create api token: " + err);
				}
			}
		});
	});

	// Respond to a user clicking copy api key
	window.bsInitTooltips('.has_tt');
	$('#copyKey').click(function () {
		var copyText = document.getElementById("apiKey");
		copyText.select();
		navigator.clipboard.writeText($('#apiKey').val());

		window.bsTooltipSetAndShow('#copyKey', localise.set["c_c"]);

	});
	$('#copyKey').mouseout(function () {
		window.bsTooltipSet('#copyKey', localise.set["c_ck"]);
	});
}

/*
 * Add the two factor authentication popup, and its item in the profile menu.
 *
 * The profile menu is copied into every page's markup, so the item is injected here
 * instead - the same approach the api key modal already uses to avoid touching every page.
 */
function addTwoFactorPopup() {
	var	h =[],
		idx = -1;

	h[++idx] = '<div id="two_factor_popup" class="modal fade" tabindex="-1" role="dialog" aria-labelledby="twoFactorLabel" aria-hidden="true">';
	h[++idx] = '<div class="modal-dialog">';
	h[++idx] = '<div class="modal-content">';
	h[++idx] = '<div class="modal-header">';
	// Text is set here rather than through data-lang: pages call localise.setlang() before
	// setupUserProfile(), so anything injected afterwards is never visited by it
	h[++idx] = '<h4 class="modal-title" id="twoFactorLabel">' + localise.set["c_2fa"] + '</h4>';
	h[++idx] = '<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>';
	h[++idx] = '</div>';    // modal-header

	h[++idx] = '<div class="modal-body">';

	// Shown when the user has not enrolled
	h[++idx] = '<div id="tfSetup" class="d-none">';
	h[++idx] = '<p>' + localise.set["c_2fa_scan"] + '</p>';
	h[++idx] = '<div class="text-center mb-3"><img id="tfQr" alt="" class="img-fluid"></div>';
	h[++idx] = '<div class="mb-3">';
	h[++idx] = '<label for="tfSecret" class="form-label">' + localise.set["c_2fa_manual"] + '</label>';
	h[++idx] = '<input type="text" id="tfSecret" class="form-control" readonly>';
	h[++idx] = '</div>';
	h[++idx] = '</div>';

	// Shown when the user has enrolled
	h[++idx] = '<div id="tfEnabled" class="d-none">';
	h[++idx] = '<p>' + localise.set["c_2fa_on"] + '</p>';
	h[++idx] = '<p>' + localise.set["c_2fa_remove_help"] + '</p>';
	h[++idx] = '</div>';

	h[++idx] = '<div class="mb-3">';
	h[++idx] = '<label for="tfCode" class="form-label">' + localise.set["c_2fa_code"] + '</label>';
	h[++idx] = '<input type="text" id="tfCode" class="form-control" inputmode="numeric" autocomplete="one-time-code" maxlength="6">';
	h[++idx] = '</div>';

	h[++idx] = '<div id="tfAlert" class="alert alert-danger d-none" role="alert"></div>';
	h[++idx] = '</div>';    // modal-body

	h[++idx] = '<div class="modal-footer">';
	h[++idx] = '<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">';
	h[++idx] = localise.set["c_close"];
	h[++idx] = '</button>';
	h[++idx] = '<button id="tfEnable" type="button" class="btn btn-primary d-none">';
	h[++idx] = localise.set["c_2fa_enable"];
	h[++idx] = '</button>';
	h[++idx] = '<button id="tfRemove" type="button" class="btn btn-danger d-none">';
	h[++idx] = localise.set["c_2fa_remove"];
	h[++idx] = '</button>';
	h[++idx] = '</div>';    // modal-footer
	h[++idx] = '</div>';        // modal-content
	h[++idx] = '</div>';            // modal-dialog
	h[++idx] = '</div>';                // popup

	$(document.body).append(h.join(''));

	// Put the menu item above logout, which is always the last item
	var menuItem = '<a class="dropdown-item" id="m_two_factor" '
		+ 'data-bs-toggle="modal" data-bs-target="#two_factor_popup" href="#" '
		+ 'aria-label="Two factor authentication">' + localise.set["c_2fa"] + '</a>';
	var $logout = $('#userProfileLogout');
	if($logout.length > 0) {
		$logout.before(menuItem);
	} else {
		$('.dropdown-menu[aria-labelledby="m_profile"]').append(menuItem);
	}

	enableTwoFactorPopup();
}

/*
 * Respond to events on the two factor popup
 */
function enableTwoFactorPopup() {

	function tfError(msg) {
		$('#tfAlert').removeClass('d-none').text(msg);
	}

	function tfClearError() {
		$('#tfAlert').addClass('d-none').text('');
	}

	/*
	 * The secret is created when the dialog is opened, not when it is saved, because the
	 * user has to be able to scan it before they can produce a code to confirm it.  It does
	 * nothing until a code confirms it.
	 */
	$('#two_factor_popup').on('show.bs.modal', function () {

		tfClearError();
		$('#tfCode').val('');
		$('#tfSetup,#tfEnabled,#tfEnable,#tfRemove').addClass('d-none');

		addHourglass();
		$.ajax({
			url: '/surveyKPI/twofactor/status',
			cache: false,
			success: function (data) {
				removeHourglass();
				if (handleLogout(data)) {
					if (data.enabled) {
						$('#tfEnabled,#tfRemove').removeClass('d-none');
					} else {
						startEnrolment();
					}
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if (handleLogout(xhr.responseText)) {
					tfError(localise.set["c_error"] + ": " + err);
				}
			}
		});
	});

	function startEnrolment() {
		addHourglass();
		$.ajax({
			type: "POST",
			url: '/surveyKPI/twofactor/enrol',
			cache: false,
			success: function (data) {
				removeHourglass();
				if (handleLogout(data)) {
					if (data.qrPng) {
						$('#tfQr').attr('src', data.qrPng).show();
					} else {
						$('#tfQr').hide();		// Fall back to typing the secret in
					}
					$('#tfSecret').val(data.secret);
					$('#tfSetup,#tfEnable').removeClass('d-none');
					$('#tfCode').focus();
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if (handleLogout(xhr.responseText)) {
					tfError(xhr.responseText || err);
				}
			}
		});
	}

	function submitCode(url, onDone) {
		var code = $('#tfCode').val();
		if (!code) {
			tfError(localise.set["c_2fa_code"]);
			return;
		}
		tfClearError();
		addHourglass();
		$.ajax({
			type: "POST",
			url: url,
			cache: false,
			contentType: "application/x-www-form-urlencoded",
			data: {code: code},
			success: function (data) {
				removeHourglass();
				if (handleLogout(data)) {
					onDone();
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if (handleLogout(xhr.responseText)) {
					tfError(xhr.responseText || err);
					$('#tfCode').val('').focus();
				}
			}
		});
	}

	$('#tfEnable').on("click", function () {
		submitCode('/surveyKPI/twofactor/confirm', function () {
			window.bsModalHide('#two_factor_popup');
			alert(localise.set["c_2fa_on"]);
		});
	});

	$('#tfRemove').on("click", function () {
		submitCode('/surveyKPI/twofactor/remove', function () {
			window.bsModalHide('#two_factor_popup');
			alert(localise.set["c_2fa_off"]);
		});
	});
}

/*
 * Save the currently logged on user's details
 */
function saveCurrentUser(user, $dialog) {

	var fd = new FormData();
	fd.append("user", JSON.stringify(user));
	addHourglass();
	$.ajax({
		method: "POST",
		cache: false,
		contentType: false,
		processData: false,
		url: "/surveyKPI/user",
		data: fd,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				if (data.error) {
					if ($dialog) {
						$('#me_alert').removeClass('alert-success d-none').addClass('alert-danger').text(data.msg).show();
					} else {
						alert(localise.set["c_error"] + " : " + data.msg);  // legacy non bootstrap
					}
				} else if ($dialog) {
					window.bsModalHide($dialog);
				}
				updateUserDetails(data, undefined);
			}

		}, error: function(data, status) {
			removeHourglass();
			alert(localise.set["c_error"] + " : " + data.responseText);
		}
	});
}

function getAvailableTimeZones(callback) {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/utility/timezones",
		cache: true,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				if (typeof callback == "function") {
					callback(data);
				}
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		}
	});
}

function showTimeZones(timeZones) {
	var h =[],
		idx = -1,
		i,
		tz;

	for (i = 0; i < timeZones.length; i++) {
		tz = timeZones[i];
		h[++idx] = '<option value="';
		h[++idx] = tz.id;
		h[++idx] = '">';
		h[++idx] = htmlEncode(tz.name);
		h[++idx] = '</option>';
	}
	$('.timezone_select').empty().html(h.join(''));
	if(!globals.gTimezone) {
		globals.gTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;      // Browser timezone
	}
	$('#u_tz').val(globals.gTimezone);   // Set time zone in user profile
	$('#timezone').text(localise.set["c_tz"] + ": " + globals.gTimezone);   // Show timezone where this is enabled
}

function addTimeZoneToUrl(url) {
	if(url) {
		if(url.indexOf("?") > 0) {
			url += "&";
		} else {
			url += "?";
		}
		url += "tz=";
		url += encodeURIComponent(globals.gTimezone);
	}
	return url;
}

/*
 * Create the user profile dialog and get any data it needs
 */
function setupUserProfile() {
	addUserDetailsPopupBootstrap4();
	addApiKeyPopup();
	addTwoFactorPopup();
	getAvailableTimeZones(showTimeZones);
}

function getLoggedInUser(callback, getAll, getProjects, getOrganisationsFn, hideUserDetails,
                         dontGetCurrentSurvey, getEnterprisesFn, getServerDetailsFn, getSMSNumbers) {

	globals.gIsAdministrator = false;
	globals.gIsDpo = false;
	globals.gIsTemplateSubmit = false;

	addHourglass();
	$.ajax({
		url: "/surveyKPI/user",
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				var i;

				if(checkTwoFactorDue(data)) {
					return;
				}

				globals.gServerCanSendEmail = data.sendEmail;

				globals.gEmailEnabled = data.allow_email;
				globals.gFacebookEnabled = data.allow_facebook;
				globals.gTwitterEnabled = data.allow_twitter;
				globals.gCanEdit = data.can_edit;
				globals.gEnableRedact = data.enable_redact;
				globals.gSendTrail = data.ft_send_location;
				globals.gAlertSeen = data.seen;		// Alerts have been acknowledged
				globals.gLastAlertTime = data.lastalert;
				globals.gOrgId = data.o_id;
				globals.gEntId = data.e_id;
				globals.gEnterpriseName = data.enterprise_name;
				globals.gSetAsTheme = data.set_as_theme;
				globals.gNavbarColor = data.navbar_color;
				globals.gNavbarTextColor = data.navbar_text_color;
				globals.gTraining = data.training;
				globals.gRefreshRate = data.refresh_rate;

				if (data.timezone) {
					globals.gTimezone = data.timezone;
				} else {
					globals.gTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
				}
				$('#u_tz').val(globals.gTimezone);

				if (!hideUserDetails) {
					updateUserDetails(data, getOrganisationsFn, getEnterprisesFn, getServerDetailsFn);
				}

				if(getSMSNumbers) {
					getSMSNumbers();
				}

				if(data.totalTasks > 0) {
					$('.total_tasks').html('(' + htmlEncode(data.totalTasks) + ')').addClass('btn-danger');
				}

				if (!dontGetCurrentSurvey) {	// Hack, on edit screen current survey is set as parameter not from the user's defaults
					globals.gCurrentSurvey = data.current_survey_id;
					globals.gCurrentSurveyIdent = data.current_survey_ident;
				}
				globals.gCurrentProject = data.current_project_id;
				globals.gCurrentTaskGroup = data.current_task_group_id;
				$('#projectId').val(globals.gCurrentProject);		// Set the project value for the hidden field in template upload
				if (data.groupSurveys) {
					for (i = 0; i < data.groupSurveys.length; i++) {
						globals.gGroupSurveys[data.groupSurveys[i].sId] = data.groupSurveys[i].groupIdent;
						globals.gSubForms[data.groupSurveys[i].sId] = data.groupSurveys[i].fName;
					}
				}

				setOrganisationTheme();

				if (getProjects) {
					getMyProjects(globals.gCurrentProject, callback, getAll);	// Get projects
				} else {
					if (typeof callback !== "undefined") {
						callback(globals.gCurrentSurvey);				// Call the callback with the correct current survey
					}
				}
			}

		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0 || xhr.status == 401) {
					return;  // Not an error or an authorisation error which is handled by the service worker
				} else {
					console.log("Error: Failed to get user details: " + err);

					var msg = localise.set["c_error"] + ": ";
					if (err && err.message && err.message.indexOf('Unauthorized') >= 0) {
						msg += localise.set["c_auth"];
					} else {
						msg += err;
					}
					alert(msg);
				}
			}
		}
	});
}

/*
 * ===============================================================
 * Common functions for managing media (on both the edit page and shared resource page)
 * ===============================================================
 */

/*
 * Upload files to the server
 */
function uploadFiles(url, formName, callback1) {

	let f = document.forms.namedItem(formName),
		formData = new FormData(f);

	url = addUrlParam(url, "getlist=true");
	addHourglass();
	$('.submitFiles').addClass('disabled');
	$.ajax({
		url: url,
		type: 'POST',
		data: formData,
		cache: false,
		contentType: false,
		processData:false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				let cb1 = callback1;
				$('.upload_file_msg').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["c_success"]);
				if (typeof cb1 === "function") {
					cb1(data);
				}
				document.forms.namedItem(formName).reset();
				window.bsModalHide('#fileAddLocations');
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				document.forms.namedItem(formName).reset();
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					var msg = htmlEncode(xhr.responseText);
					if (msg && msg.indexOf("no tags") >= 0) {
						msg = localise.set["msg_u_nt"];
					} else {
						msg = localise.set["msg_u_f"] + " : " + msg;
					}
					$('.upload_file_msg').show().removeClass('alert-success').addClass('alert-danger').html(msg);
					window.bsModalHide('#fileAddLocations');
				}
			}
		}
	});
}

/*
 * Add a parameter to a URL
 */
function addUrlParam(url, param) {
	if(url.indexOf("?") > 0) {
		url += "&" + param;
	} else {
		url += "?" + param;
	}
	return url;
}

/*
 * Refresh the media view and then set the mode to manage
 */
function refreshMediaViewManage(data, sId) {
	refreshMediaView(data, sId);
	$('.mediaManage').show();
	$('.mediaSelect').hide();
}
/*
 * Refresh the view of any attached media if the available media items has changed
 * sId is set if a resources for that survey are being viewed
 */
function refreshMediaView(data, sId) {

	var i,
		$elementMedia,
		$elementCsv,
		hCsv = [],
		idxCsv = -1,
		hMedia = [],
		idxMedia = -1;

	if(sId) {
		$('#survey_id').val(sId);
	}

	if(data) {
		window.gFiles = data.files;
		let files = data.files;

		$elementMedia = $('#filesOrg');
		$elementCsv = $('#csvOrg');

		if(files) {
			for (i = 0; i < files.length; i++) {
				if (files[i].type === 'csv') {
					hCsv[++idxCsv] = getMediaRecord(files[i], 'csv', i, sId > 0);
				} else {
					hMedia[++idxMedia] = getMediaRecord(files[i], 'media', i, sId > 0);
				}
			}
		}

		$elementMedia.html(hMedia.join(""));
		$elementCsv.html(hCsv.join(""));

		$('.media_delete').click(function () {
			let item = window.gFiles[$(this).val()];

			if(confirm(localise.set["msg_confirm_del"] + " " + htmlEncode(item.name))) {
				delete_media(item.name, sId);
			}
		});

		$('.media_history').click(function () {
			var item = window.gFiles[$(this).val()];
			var url = '/app/resource_history.html?resource=' + item.name;
			if(sId) {
				url += '&survey_id=' + sId;
			}
			window.location.href = url;
		});

		$('.csv_replace').click(function(e) {

			$('#fileCsv').show();
			$('#fileMedia').hide();

			replace(window.gFiles[$(this).val()]);
		});

		$('.media_replace').click(function(e) {

			$('#fileCsv').hide();
			$('#fileMedia').show();

			replace(window.gFiles[$(this).val()]);
		});

	}

	// If this is the organisational view we can refresh the list of choices for selecting vector maps
	if(!sId) {
		refreshVectorSelects(data);
	}
}

function replace(item) {

	$('#uploadAction').val('replace');
	$('#itemName').val(getBaseName(item.name));

	$('.upload_alert').hide();
	$('.notreplace').hide();
	$('#media_add_title').text(localise.set["tm_c_sr_rep"] + ": " + item.name);

	window.bsModalShow('#fileAddPopup');

}
function getBaseName(fileName) {
	let lastDot = fileName.lastIndexOf(".");
	let baseName = fileName;
	if (lastDot !== -1) {
		baseName = fileName.substr(0, lastDot);
	}
	return baseName;
}
function getMediaRecord(file, panel, record, surveyLevel) {
	var h = [],
		idx = -1;

	h[++idx] = '<tr class="';
	h[++idx] = htmlEncode(file.type);
	h[++idx] = '">';

	if(panel === 'media') {
		h[++idx] = '<td class="preview">';
		h[++idx] = '<a target="_blank" href="';
		h[++idx] = htmlEncode(file.url) + addCacheBuster(file.url);
		h[++idx] = '">';
		if (file.type == "audio") {
			h[++idx] = addAudioIcon();
		} else if (file.type == "geojson") {
			h[++idx] = addVectorMapIcon();
		} else {
			h[++idx] = '<img width="100" height="100" src="';
			h[++idx] = htmlEncode(file.thumbnailUrl) + addCacheBuster(file.thumbnailUrl);
			h[++idx] = '" alt="';
			h[++idx] = htmlEncode(file.name);
			h[++idx] = '">';
		}
		h[++idx] = '</a>';
		h[++idx] = '</td>';
	}

	h[++idx] = '<td class="filename">';
	h[++idx] = '<p>';
	h[++idx] = htmlEncode(file.name);
	if(panel === 'csv' && file.loaded === false) {
		h[++idx] = ' <span class="badge bg-warning text-dark" title="';
		h[++idx] = localise.set["c_not_loaded_tt"];
		h[++idx] = '">';
		h[++idx] = localise.set["c_not_loaded"];
		h[++idx] = '</span>';
	}
	h[++idx] = '</p>';
	h[++idx] = '</td>';

	h[++idx] = '<td class="mediaManage">';
	h[++idx] = localTime(file.modified);
	h[++idx] = '</td>';

	h[++idx] = '<td class="mediaManage">';
	h[++idx] = '<p>';
	h[++idx] = htmlEncode(file.size);
	h[++idx] = '</p>';
	h[++idx] = '</td>';

	h[++idx] = '<td class="mediaManage">';
	h[++idx] = '<button class="btn ';
	h[++idx] = (panel === 'csv') ? 'csv_replace' : 'media_replace';
	h[++idx] = '" value="';
	h[++idx] = record;
	h[++idx] = '">';
	h[++idx] = '<i class="fas fa-sync-alt"></i>';
	h[++idx] = '</button>';
	h[++idx] = '</td>';

	// Action Buttons
	let downloadUrl = '/surveyKPI/shared/latest/' + file.name
		+ (surveyLevel ? '?sIdent=' + globals.gCurrentSurveyIdent : '');
	h[++idx] = '<td class="mediaManage">';
	h[++idx] = '<a class="media_download btn btn-info" href="';					// Download
	h[++idx] = htmlEncode(downloadUrl + addCacheBuster(downloadUrl));
	h[++idx] = '">';
	h[++idx] = '<i class="fas fa-download"></i>'
	h[++idx] = '</a>';
	h[++idx] = '<button class="media_history btn btn-primary" value="';	// History
	h[++idx] = record;
	h[++idx] = '">';
	h[++idx] = '<i class="fas fa-landmark"></i>'
	h[++idx] = '</button>';
	h[++idx] = '<button class="media_delete btn btn-danger" value="';		// Delete
	h[++idx] = record;
	h[++idx] = '">';
	h[++idx] = '<i class="fas fa-trash-alt"></i>'
	h[++idx] = '</button>';

	h[++idx] = '</td>';

	h[++idx] = '<td class="mediaSelect">';
	h[++idx] = '<button class="mediaAdd btn btn-success">';
	h[++idx] = '<i class="fas fa-plus"></i> '
	h[++idx] = localise.set['c_add'];
	h[++idx] = '</button>';
	h[++idx] = '</td>';


	h[++idx] = '</tr>';

	return h.join('');
}
/*
 * Refresh the vector select lists
 */
function refreshVectorSelects(data) {

	var i,
		$vectorData = $('#vector_data'),
		$vectorStyle = $('#vector_style'),
		h_d = [],
		idx_d = -1,
		h_s = [],
		idx_s = -1,
		files;

	if(data) {
		files = data.files;

		for(i = 0; i < files.length; i++){
			if(files[i].type === "geojson") {
				h_d[++idx_d] = '<option value="';
				h_d[++idx_d] = htmlEncode(files[i].name);
				h_d[++idx_d] = '">';
				h_d[++idx_d] = htmlEncode(files[i].name);
				h_d[++idx_d] = '</option>';
			}

			if(files[i].type === "TODO") {
				h_s[++idx_s] = '<option value="';
				h_s[++idx_s] = htmlEncode(files[i].name);
				h_s[++idx_s] = '">';
				h_s[++idx_s] = htmlEncode(files[i].name);
				h_s[++idx_s] = '</option>';
			}

		}


		$vectorData.html(h_d.join(""));
		$vectorStyle.html(h_s.join(""));
	}
}

function addAudioIcon() {
	var h = [],
		idx = -1;

	h[++idx] = '<span class="has_tt" title="Audio">';
	h[++idx] = '<span class="glyphicon glyphicon-volume-up edit_type"></span>';
	h[++idx] = '</span>';

	return h.join('');
}

function addVectorMapIcon() {
	var h = [],
		idx = -1;

	h[++idx] = '<span class="has_tt" title="Audio">';
	h[++idx] = '<span class="glyphicon glyphicon glyphicon-map-marker edit_type"></span>';
	h[++idx] = '</span>';

	return h.join('');
}

function getFilesFromServer(sId, callback, getall) {

	let url = '/surveyKPI/upload/media';
	let hasParams = false;
	if(sId) {
		url += '?survey_id=' + sId;
		hasParams = true;
	}
	if(getall) {
		url += (hasParams ? '&' : '?') + 'getall=true';
	}

	url += addCacheBuster(url);

	addHourglass();
	$.ajax({
		url: url,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				let surveyId = sId;
				callback(data, surveyId);
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					$('.upload_file_msg').removeClass('alert-success').addClass('alert-danger').html("Error: " + htmlEncode(err));
				}
			}
		}
	});
}

/*
 * Delete a media file
 */
function delete_media(filename, sId) {

	var url = "/surveyKPI/shared/file/" + encodeURIComponent(filename);

	if(sId > 0) {
		url += '?survey_id=' + sId;
	}

	addHourglass();
	$.ajax({
		url: url,
		type: 'DELETE',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				var surveyId = sId;
				getFilesFromServer(surveyId, refreshMediaViewManage, false);
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert("Error: " + err);
				}
			}
		}
	});

}
/*
 * ===============================================================
 * Hourglass Functions
 * ===============================================================
 */

function addHourglass() {

	if(gWait === 0) {

		$("#hour_glass,.hour_glass,.sk-spinner").show();
	}
	++gWait;
}

function removeHourglass() {

	--gWait;
	if(gWait === 0) {

		$("#hour_glass,.hour_glass,.sk-spinner").hide();
	}

}

/*
 * ===============================================================
 * Survey Functions
 * ===============================================================
 */

/*
 * Load the surveys from the server
 */
function loadSurveys(projectId, selector, getDeleted, addAll, callback, useIdx, sId, addNone, incReadOnly) {

	var url="/surveyKPI/surveys?projectId=" + projectId + "&blocked=true";

	if(selector === undefined) {
		selector = ".survey_select";	// Update the entire class of survey select controls
	}

	if(typeof projectId !== "undefined" && projectId > 0) {

		if(getDeleted) {
			url+="&deleted=true";
		}

		addHourglass();

		$.ajax({
			url: url,
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					var sel = selector;
					var all = addAll;

					showSurveyList(data, sel + ".data_survey", all, true, false, useIdx, sId, addNone, false, incReadOnly);
					showSurveyList(data, sel + ".oversight_survey", all, false, true, useIdx, sId, addNone, false, incReadOnly);
					showSurveyList(data, sel + ".data_oversight_survey", all, true, true, useIdx, sId, addNone, false, incReadOnly);
					showSurveyList(data, ".bundle_select", all, true, true, false, sId, addNone, true, incReadOnly);

					if (typeof callback == "function") {
						callback(data);
					}
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						console.log("Error: Failed to get list of surveys: " + err);
					}
				}
			}
		});
	} else {
		var $elem = $('.data_survey, .oversight_survey, .data_oversight_survey');
		$elem.empty();
		if(addAll) {
			$elem.append('<option value="_all">' + localise.set["c_all_s"] + '</option>');
		}

		if(callback) {
			callback();
		}

	}
}

/*
 * Load the surveys from the server
 */
function loadSurveyIdentList(projectId, sIdent, addAll, addNone) {

	var url="/surveyKPI/surveys/project/" + projectId;
	var selector = ".survey_select";

	if(typeof projectId !== "undefined" && projectId > 0) {
		addHourglass();
		$.ajax({
			url: url,
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					var sel = selector;

					showIdentSurveyList(data, sel, addAll, sIdent, addNone);

				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						console.log("Error: Failed to get list of surveys: " + err);
					}
				}
			}
		});
	}
}

/*
 * Show the surveys in select controls
 */
function showSurveyList(data, selector, addAll, dataSurvey, oversightSurvey, useIdx, sId, addNone, bundle, incReadOnly) {

	var i,
		item,
		h = [],
		idx = -1,
		$elem,
		$elem_disable_blocked,
		selValue;

	$elem = $(selector);
	$elem_disable_blocked = $(selector + ".disable_blocked");

	$elem.empty();
	var valueSelected = false;
	if(addAll) {
		h[++idx] = '<option value="_all">';
		h[++idx] = localise.set["c_all_s"];		// All Surveys
		h[++idx] = '</option>';

		selValue = "_all";
		valueSelected = true;
	}
	if(addNone) {
		h[++idx] = '<option value="0">';
		h[++idx] = localise.set["c_none"];		// No survey
		h[++idx] = '</option>';
	}

	var bundleObj = {};
	for(i = 0; i < data.length; i++) {
		item = data[i];
		if(!bundle || !bundleObj[item.groupSurveyDetails]) {	// If this is for a bundle list remove duplicate entries
			if ((incReadOnly || !item.readOnlySurvey) && (item.dataSurvey && dataSurvey || item.oversightSurvey && oversightSurvey)) {
				h[++idx] = '<option';
				if (!valueSelected && !item.blocked) {
					valueSelected = true;
					selValue = useIdx ? i : item.id;
				}
				if (item.blocked && !bundle) {
					h[++idx] = ' class="blocked"';
				}
				h[++idx] = ' value="';
				if(bundle) {
					h[++idx] = useIdx ? i : item.groupSurveyIdent;
				} else {
					h[++idx] = useIdx ? i : item.id;
				}
				h[++idx] = '">';
				if(bundle){
					h[++idx] = htmlEncode(item.groupSurveyDetails);
					bundleObj[item.groupSurveyDetails] = '1';
				} else {
					h[++idx] = htmlEncode(item.displayName);

					if (item.blocked) {
						h[++idx] = ' (' + localise.set["c_blocked"] + ')';
					}
				}
				h[++idx] = '</option>';
			}
			if (typeof sId === 'undefined') {
				if (globals.gCurrentSurvey > 0 && globals.gCurrentSurvey === item.id) {
					selValue = useIdx ? i : item.id;
				}
			} else {
				if (sId > 0 && sId === item.id) {
					selValue = useIdx ? i : item.id;
				}
			}
		}
	}

	$elem.empty().append(h.join(''));
	$elem.val(selValue);
	$("option.blocked", $elem_disable_blocked).attr("disabled", "disabled");

}

/*
 * Show the surveys in select boxes
 */
function showIdentSurveyList(data, selector, addAll, sIdent, addNone) {

	var i,
		item,
		h = [],
		idx = -1,
		$elem;

	$elem = $(selector);

	$elem.empty();
	if(addAll) {
		h[++idx] = '<option value="_all">';
		h[++idx] = localise.set["c_all_s"];		// All Surveys
		h[++idx] = '</option>';
	}
	if(addNone) {
		h[++idx] = '<option value="_none">';
		h[++idx] = localise.set["c_none"];		// No Survey
		h[++idx] = '</option>';
	}

	for(i = 0; i < data.length; i++) {
		item = data[i];
		h[++idx] = '<option';
		h[++idx] = ' value="';
		h[++idx] = item.ident;
		h[++idx] = '">';
		h[++idx] = htmlEncode(item.name);
		h[++idx] = '</option>';
	}

	$elem.empty().append(h.join(''));
	if(sIdent) {
		$elem.val(sIdent);
	} else {
		$elem.val("_none");
	}

}


// Common Function to get the language and question list (for the default language)
function getLanguageList(sId, callback, addNone, selector, setGroupList, filterQuestion) {

	if(typeof sId === "undefined") {
		sId = globals.gCurrentSurvey;
	}

	if(typeof filterQuestion === "undefined") {
		filterQuestion = "-1";
	}

	function getAsyncLanguageList(sId, theCallback, selector, filterQuestion) {
		addHourglass();
		$.ajax({
			url: languageListUrl(sId),
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					globals.gSelector.setSurveyLanguages(sId, data);
					retrievedLanguages(sId, selector, data, theCallback, filterQuestion, setGroupList, addNone);
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["c_error"] + ": " + err);
					}
				}
			}
		});
	}

	var data = globals.gSelector.getSurveyLanguages(sId);
	if(data) {
		retrievedLanguages(sId, selector, data, callback, filterQuestion, setGroupList, addNone);
	} else {
		getAsyncLanguageList(sId, callback, selector, filterQuestion);
	}
}

/*
 * Called after languages have been retrieved
 */
function retrievedLanguages(sId, selector, data, theCallback, filterQuestion, setGroupList, addNone) {
	if(selector) {
		setSurveyViewLanguages(data, undefined, selector, addNone);
	} else {
		setSurveyViewLanguages(data, undefined, '#settings_language', false);
		setSurveyViewLanguages(data, undefined, '#export_language', true);
		setSurveyViewLanguages(data, undefined, '#language_name', false);
	}

	if(data[0]) {
		var dateQId = -1;
		if(typeof gTaskStart !== "undefined") {
			dateQId = gTaskStart;
		}
		getQuestionList(sId, data[0], filterQuestion, "-1", theCallback, setGroupList, undefined, dateQId, undefined, undefined, undefined);	// Default language to the first in the list
	} else {
		if(typeof theCallback === "function") {
			theCallback();
		}
	}
}

//Function to get the question list
function getQuestionList(sId, language, qId, groupId, callback, setGroupList, view, dateqId, qName, assignQuestion, scQuestion) {

	function getAsyncQuestionList(sId, language, theCallback, groupId, qId, view, dateqId, qName, assignQuestion, setGroupList, scQuestion) {

		var excludeReadOnly = true;
		if(setGroupList) {
			excludeReadOnly = false;		// Include read only questions in group list
		}
		addHourglass();
		$.ajax({
			url: questionListUrl(sId, language, excludeReadOnly),
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					globals.gSelector.setSurveyQuestions(sId, language, data);
					setSurveyViewQuestions(data, qId, view, dateqId, qName, assignQuestion, scQuestion);

					if($('.sp_update_options').is(':visible')) {
						spRefreshFieldSelects();
					}

					if (setGroupList) {
						var vh = globals.viewHandlers || {};
						if (typeof vh.setSurveyViewQuestionGroups === "function") vh.setSurveyViewQuestionGroups(data, groupId);
					}
					if (typeof theCallback === "function") {
						theCallback();
					}
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert("Error: Failed to get list of questions: " + err);
					}
				}
			}
		});
	}

	getAsyncQuestionList(sId, language, callback, groupId, qId, view, dateqId, qName, assignQuestion, setGroupList, scQuestion);
}

//Function to get the meta list
function getMetaList(sId, metaItem) {

	addHourglass();
	$.ajax({
		url: "/surveyKPI/metaList/" + sId,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gSelector.setSurveyMeta(sId, data);
				setSurveyViewMeta(data, metaItem);
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		}
	});
}

/*
 * Function to get the list of notification alerts
 * These are extracted from the settings for the survey
 */
function getAlertList(sId, alertId) {

	addHourglass();
	$.ajax({
		url: "/surveyKPI/cases/settings/" + sId,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gSelector.setSurveyAlerts(sId, data);
				setSurveyAlerts(data, alertId);
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		}
	});
}


//Set the language list in the survey view control
function setSurveyViewLanguages(list, language,elem, addNone) {

	var $languageSelect = $(elem),
		i;

	$languageSelect.empty();
	if(addNone) {
		$languageSelect.append('<option value="none">' + localise.set["c_none"] + '</option>');
	}

	for(i = 0; i < list.length; i++) {
		$languageSelect.append('<option value="' + htmlEncode(list[i]) + '">' + htmlEncode(list[i]) + '</option>');
	}

	if(language) {
		$languageSelect.val(language);
	}
}

// Set the question list in the survey view control
function setSurveyViewQuestions(list, qId, view, dateqId, qName, assignQuestion, scQuestion) {

	var $questionSelect = $('.selected_question'),
		$dateQuestions = $('.date_questions'),
		$scQuestions = $('#sc_question'),
		$questionNameSelect = $('.selected_name_question'),     // this should replace selected_question
		$assignQuestion = $('#assign_question'),
		label;

	$questionSelect.empty();
	$questionSelect.append('<option value="-1">' + localise.set["c_none"] + '</option>');

	$questionNameSelect.empty();
	$questionNameSelect.append('<option value="-1">' + localise.set["c_none"] + '</option>');

	$dateQuestions.empty();
	$dateQuestions.append('<option value="-1">' + localise.set["ed_i_c"] + '</option>');

	$scQuestions.empty();

	if(list) {
		$.each(list, function(j, item) {
			if(typeof item.q === "undefined") {
				label = "";
			} else {
				label = item.q;
			}

			$questionSelect.append('<option value="' + item.id + '">' + htmlEncode(item.name + " : " + label) + '</option>');
			$questionNameSelect.append('<option value="' + item.name + '">' + htmlEncode(item.name) + '</option>');
			if(item.type === 'timestamp' || item.type === 'dateTime' || item.type == 'date') {
				$dateQuestions.append('<option value="' + item.id + '">' + htmlEncode(item.name + " : " + label) + '</option>');
			}
			if(item.type === 'server_calculate') {
				let name = htmlEncode(item.name);
				$scQuestions.append(`<option value="${item.name}">${name}</option>`);
			}
		});
	}
	if(!qId) {
		qId = "-1";
	}
	$questionSelect.val(qId);

	if(!qName) {
		qName = "-1";
	}
	$questionNameSelect.val(qName);
	$assignQuestion.val(assignQuestion);

	if(!dateqId) {
		dateqId = "-1";
	}
	$dateQuestions.val(dateqId);

	// Server calculate question
	if(scQuestion) {
		$scQuestions.val(scQuestion);
	}

	if(view) {
		setFilterFromView(view);	// Set the filter dialog settings
	}

}

// Set the meta list in the survey view control
function setSurveyViewMeta(list, metaItem) {

	var $metaSelect = $('.selected_meta'),
		item,
		i;

	$metaSelect.empty();

	// Add none
	$metaSelect.append('<option value="-1">' + localise.set["c_none"] + '</option>');

	// Add the user who submitted the survey
	$metaSelect.append('<option value="_user">' + localise.set["c_submitter"] + '</option>');

	if(list) {
		for(i = 0; i < list.length; i++) {
			item = list[i];
			$metaSelect.append('<option value="' + item.name + '">' + htmlEncode(item.name) + '</option>');
		}
	}
	if(!metaItem) {
		metaItem = "-1";
	}
	$metaSelect.val(metaItem);

}

/*
 * Populate the alert list
 */
function setSurveyAlerts(settings, alertId) {

	var $elem = $('.alert_list'),
		item,
		i;

	$elem.empty();

	if(settings && settings.alerts) {
		for(i = 0; i < settings.alerts.length; i++) {
			item = settings.alerts[i];
			$elem.append('<option value="' + item.id + '">' + htmlEncode(item.name) + '</option>');
		}
	}
	if(alertId) {
		$elem.val(alertId);
	}


}

/*
 * ------------------------------------------------------------
 * Web service Functions
 */
function languageListUrl (sId) {

	var url = "/surveyKPI/languages/";
	url += sId;
	return url;
}

/*
 * Web service handler for retrieving available "count" questions for graph
 *  @param {string} survey
 */
function questionListUrl (sId, language, exc_read_only) {

	var url = "/surveyKPI/questionList/",
		ro_text;

	if(exc_read_only) {
		ro_text = "true";
	} else {
		ro_text = "false";
	}

	url += sId;
	url += "/" + encodeURIComponent(language);
	url += "?exc_read_only=" + ro_text;
	return url;
}

/**
 * Web service handler for question Meta Data
 * @param {string} survey id
 * @param {string} question id
 */
function questionMetaURL (sId, lang, qId) {

	var url = "/surveyKPI/question/";
	url += sId;
	url += "/" + lang;
	url += "/" + qId;
	url += "/getMeta";
	return url;
}

/*
 * Get a survey details - depends on globals being set
 */
function getSurveyDetails(callback, get_changes, hide_soft_deleted) {

	var tz = globals.gTimezone;
	var url="/surveyKPI/surveys/" + globals.gCurrentSurvey;
	if(get_changes) {
		url += "?get_changes=true";
		url += "&tz=" + encodeURIComponent(tz);
	} else {
		url += "?tz=" + encodeURIComponent(tz);
	}
	if(hide_soft_deleted) {
		url += "&get_soft_delete=false";
	}

	if(!globals.gCurrentSurvey) {
		alert("Error: Can't get survey details, Survey identifier not specified");
	} else {
		addHourglass();
		$.ajax({
			url: url,
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					globals.model.setSurveyData(data);
					globals.model.setSettings();
					setLanguages(data.languages, callback);

					if (typeof callback == "function") {
						callback();
					}
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						if (xhr.status == 404) {
							// The current survey has probably been deleted or the user no longer has access
							globals.gCurrentSurvey = undefined;
							return;
						}
						alert("Error: Failed to get survey: " + err);
					}
				}
			}
		});
	}
}

/*
 * Set the languages for the editor
 */
function setLanguages(languages, languageCallback) {

	var h = [],
		h2 = [],
		idx = -1,
		idx2 = -1,
		$lang_menu = $('.language_menu_list'),
		$lang = $('.language_list'),
		$lang1 = $('#language1'),
		$lang2 = $('#language2'),
		i;

	globals.gLanguage1 = 0;	// Language indexes used for translations
	globals.gLanguage2 = 0;
	if(languages.length > 1) {
		globals.gLanguage2 = 1;
	}

	for (i = 0; i < languages.length; i++) {
		h[++idx] = '<a data-lang="';
		h[++idx] = i;
		h[++idx] = '" class="dropdown-item" href="javascript:void(0)">';
		h[++idx] = htmlEncode(languages[i].name);
		h[++idx] = '</a>';

		h2[++idx2] = '<option value="';
		h2[++idx2] = i;
		h2[++idx2] = '">';
		h2[++idx2] = htmlEncode(languages[i].name);
		h2[++idx2] = '</option>';
	}

	$lang_menu.empty().append(h.join(""));
	$lang.empty().append(h2.join(""));

	$('#langSelected').text(languages[ globals.gLanguage].name);
	$('.language_menu_list a').click(function() {
		globals.gLanguage = $(this).data("lang");
		$('#langSelected').text(languages[ globals.gLanguage].name);
		languageCallback();
	});

	$lang1.val(globals.gLanguage1);
	$lang2.val(globals.gLanguage2)
}

/*
 * Get a survey details - depends on globals being set
 */
function createNewSurvey(name, existing, existing_survey, shared_results, callback) {

	console.log("create new: " + existing + " : " + existing_survey + " : " + shared_results);

	var url="/surveyKPI/surveys/new/" + globals.gCurrentProject + "/" + encodeURIComponent(name);
	if(!existing) {
		existing_survey = 0;
	}

	addHourglass();
	$.ajax({
		type: "POST",
		url: url,
		cache: false,
		dataType: 'json',
		data: {
			existing: existing,
			existing_survey: existing_survey,
			existing_form: 0,
			shared_results: shared_results
		},
		success: function(data) {
			removeHourglass();

			if(handleLogout(data)) {
				globals.model.setSurveyData(data);
				globals.model.setSettings();
				globals.gCurrentSurvey = data.id;

				saveCurrentProject(-1, globals.gCurrentSurvey, undefined);	// Save the current survey id

				// Notify parent window (SharePoint extension hosting the editor in an iframe)
				if(window.parent && window.parent !== window) {
					try {
						window.parent.postMessage({
							type: 'smapAction',
							action: 'formCreated',
							status: 'success',
							surveyIdent: data.ident,
							surveyId: data.id,
							surveyName: data.displayName
						}, '*');
					} catch (e) { /* parent unreachable */ }
				}

				setLanguages(data.languages, callback);

				if (typeof callback == "function") {
					callback();
				}
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					bootbox.alert(localise.set["c_error"] + " " + htmlEncode(xhr.responseText));
				}
			}
		}
	});
}

/*
 * Open a form for editing
 */
function openForm(type) {

	$('.reusing_form').hide();
	$('#base_on_existing').prop('checked', false);
	$('#shared_results').prop('checked', false);
	$('#new_form_name').val("");
	if(type === "new") {
		$('.existing_form').hide();
		$('.new_form').show();
		$('#openSurveyLabel').html(localise.set["tm_g_new"]);
		$('#get_form').html(localise.set["c_create"]);
		globals.gExistingSurvey = false;
	} else {
		$('.existing_form').show();
		$('.new_form').hide();
		$('#openSurveyLabel').html(localise.set["tm_g_open"]);
		$('#get_form').html(localise.set["m_open"]);
		globals.gExistingSurvey = true;
	}
	window.bsModalShow('#openFormModal');

}

/*
 * If this is a smap server return the subdomain
 */
function getServerSubDomainName() {

	var hostname = location.hostname;
	var sd = "";

	if(hostname.indexOf('.smap.com.au') > 0) {
		sd = hostname.substring(0, hostname.indexOf('.smap.com.au'));
	} else if(hostname === 'localhost') {
		sd = 'localhost';
	}

	return sd;
}

/*
 * Return true if this is a business server
 */
function isBusinessServer() {

	var hostname = location.hostname;
	var bs = true;

	if(hostname.indexOf('smap.com.au') > 0) {
		bs = false;
	}
	if(hostname.indexOf('sg.smap.com.au') >= 0 ||
		hostname.indexOf('ubuntu1804.smap.com.au') >= 0 ||
		hostname.indexOf('demo.smap.com.au') >= 0) {
		bs = true;
	}

	return bs;
}

/*
 * Returns the class of server that has custom menus
 */
function getCustomMenuClass() {

	var hostname = location.hostname;
	var classname = undefined;

	if(hostname.indexOf('cuso.smap.com.au') >= 0) {
		classname = '.xxxx1';
	} else if(hostname.indexOf('demo.smap.com.au') >= 0) {
		classname = '.xxxx1';
	} else {
		if(hostname === 'localhost') {
			classname = '.xxxx1';   // testing
		}
	}

	return classname;
}


/*
 * Resolve to true if anyone may register on this server
 * Asks the server, which applies the same check as when a registration is submitted, so this
 * follows the server administrator's setting.  False if the server cannot be asked.
 */
function isSelfRegistrationEnabled() {
	return getSelfRegistration().then(function (data) {
		return !!data.enabled;
	});
}

/*
 * Resolve to the server's self registration details: enabled, and the Turnstile site key when
 * the registration page must show the challenge
 */
function getSelfRegistration() {
	return new Promise(function (resolve) {
		$.ajax({
			cache: false,
			dataType: 'json',
			url: "/surveyKPI/register/enabled",
			success: function (data) {
				resolve(data || {enabled: false});
			},
			error: function () {
				resolve({enabled: false});
			}
		});
	});
}

/*
 * Validate start and end dates
 */
function validDates() {
	var $d1 = $('#startDate'),
		$d2 = $('#endDate'),
		d1 = $d1.data("DateTimePicker").date(),
		d2 = $d2.data("DateTimePicker").date()

	if(!d1 || !d1.isValid()) {
		$('#ut_alert').show().text(localise.set["t_i_sd"]);
		setTimeout(function() {
			$('.form-control', '#startDate').focus();
		}, 0);
		return false;
	}

	if(!d2 || !d2.isValid()) {
		$('#ut_alert').show().text(localise.set["t_i_ed"]);
		setTimeout(function() {
			$('.form-control', '#endDate').focus();
		}, 0);
		return false;
	}

	if(d1 > d2) {
		$('#ut_alert').show().text("End date must be greater than or the same as the start date");
		setTimeout(function() {
			$('.form-control', '#startDate').focus();
		}, 0);
		return false;
	}

	$('#ut_alert').hide();
	return true;
}

/*
 * Convert a date into UTC
 */
function getUtcDate($element, start, end) {

	var theDate,
		utcDate;

	if(start) {
		theDate = $element.data("DateTimePicker").date().startOf('day');
	} else if (end) {
		theDate = $element.data("DateTimePicker").date().endOf('day');
	} else {
		theDate = $element.data("DateTimePicker").date();
	}

	utcDate = moment.utc(theDate);

	console.log("date:" + theDate.format("YYYY-MM-DD HH:mm:ss"));
	console.log("UTC:" + utcDate.format("YYYY-MM-DD HH:mm:ss"));

	return utcDate.valueOf();

}

/*
 * Get a description from a change made in the editor
 */
/*
 * The name of a form by its index in the survey, for a change log entry that names one.
 *
 * A change record is history: it was written by whatever wrote it, possibly long ago and possibly
 * by something that did not fill this in. An index of -1, or one past the end because the form has
 * since been deleted, gave "Cannot read properties of undefined" and took the whole changes page
 * down - every entry, not just the one that was incomplete.
 *
 * A change nobody can read is better than a page nobody can open.
 */
function formName(forms, index) {
	if(!forms || typeof index !== "number" || index < 0 || index >= forms.length || !forms[index]) {
		return '<span style="color:grey;">?</span>';
	}
	return htmlEncode(forms[index].name);
}

function getChangeDescription(change, version) {

	var h =[],
		idx = -1,
		oldVal,
		newVal,
		forms = globals.model.survey.forms,
		str;

	if(change.action === "external option") {
		/*
		 * Options added from a file
		 */
		h[++idx] = 'Choice <span style="color:blue;">';
		h[++idx] = htmlEncode(change.option.externalLabel);
		h[++idx] = '</span>';
		h[++idx] = ' from file: <span style="color:blue;">';
		h[++idx] = htmlEncode(change.fileName);
		h[++idx] = '</span>';

	} else if(change.action === "template_update") {
		h[++idx] = localise.set["ed_c_template"];
		h[++idx] = ' <span style="color:blue;">';
		h[++idx] = htmlEncode(change.msg);
		h[++idx] = '</span>';

	} else if(change.action === "template_add") {
		h[++idx] = localise.set["ed_a_template"];
		h[++idx] = ' <span style="color:blue;">';
		h[++idx] = htmlEncode(change.msg);
		h[++idx] = '</span>';

	} else if(change.action === "template_delete") {
		h[++idx] = ' <span style="color:red;">';
		h[++idx] = localise.set["ed_d_template"];
		h[++idx] = htmlEncode(change.msg);
		h[++idx] = '</span>';

	} else if(change.action === "settings_update" || change.action === "reference_filter") {
		// Both record a list of changed settings, only the heading differs
		h[++idx] = localise.set[change.action === "reference_filter" ? "ed_c_rf" : "ed_c_settings"];
		if(change.settingsChanges && change.settingsChanges.length > 0) {
			// Structured list of only the settings that changed (old -> new)
			h[++idx] = '<ul style="margin:0;padding-left:18px;">';
			for(var si = 0; si < change.settingsChanges.length; si++) {
				var sc = change.settingsChanges[si];
				h[++idx] = '<li>';
				h[++idx] = htmlEncode(sc.label);
				h[++idx] = ': <span style="color:red;">';
				h[++idx] = htmlEncode(sc.oldVal);
				h[++idx] = '</span> &rarr; <span style="color:blue;">';
				h[++idx] = htmlEncode(sc.newVal);
				h[++idx] = '</span></li>';
			}
			h[++idx] = '</ul>';
		} else {
			// Legacy change rows store a plain text summary in msg
			h[++idx] = ' <span style="color:blue;">';
			h[++idx] = htmlEncode(change.msg);
			h[++idx] = '</span>';
		}

	} else if(change.action === "language_update") {
		h[++idx] = localise.set["ed_c_languages"];
		h[++idx] = ' <span style="color:blue;">';
		h[++idx] = htmlEncode(change.msg);
		h[++idx] = '</span>';

	} else if(change.action === "add_preload") {
		h[++idx] = ' <span style="color:blue;">';
		h[++idx] = htmlEncode(change.msg);
		h[++idx] = '</span>';

	} else if(change.action === "del_preload") {
		h[++idx] = ' <span style="color:red;">';
		h[++idx] = htmlEncode(change.msg);
		h[++idx] = '</span>';

	} else if(change.action === "update") {

		/*
		 * Updates to questions and options and list names
		 */
		if(change.property.prop === "type") {
			newVal = htmlEncode(translateType(change.property.newVal));
			oldVal = htmlEncode(translateType(change.property.oldVal));
		} else {
			newVal = htmlEncode(change.property.newVal);
			oldVal = htmlEncode(change.property.oldVal);
		}


		if(change.property.prop === "name") {

			// Deprecate the following when the structure of these log objects is made consistent
			if(typeof change.property.type === "optionList" || change.property.type === "unknown") {
				change.type = "choice list ";
			}

			h[++idx] = change.property.type;
			h[++idx] = ' ';
			h[++idx] = localise.set["msg_ren"],
				h[++idx] = ': <span style="color:blue;">';
			h[++idx] = newVal;		// Already encoded
			h[++idx] = '</span>';
			h[++idx] = ' from: <span style="color:red;">';
			h[++idx] = oldVal;	// Already encoded
			h[++idx] = '</span>';
		} else {
			str = localise.set["ed_c_chg_p"];
			if(change.property.propType === "constraint_msg" || change.property.propType === "required_msg" || change.property.propType === "guidance_hint") {
				str = str.replace("%s1", '"' + htmlEncode(change.property.propType) + '"');
			} else {
				str = str.replace("%s1", '"' + htmlEncode(change.property.prop) + '"');
			}
			str = str.replace("%s2", htmlEncode(change.property.name));
			str = str.replace("%s3", '<span style="color:blue;">' + newVal + '</span>');	// Already encoded
			str = str.replace("%s4", '<span style="color:red;">' + oldVal + '</span>');		// Already encoded
			h[++idx] = str;
		}

	} else if(change.action === "add")  {

		/*
		 * New questions or options
		 */
		if(change.type === "question" || change.changeType === "question"){  // deprecate checking of changeType

			str = localise.set["ed_c_add_q"];
			str = str.replace("%s1", '<span style="color:blue;">' + htmlEncode(change.question.name) + "</span>");
			var typeString;
			if(change.question.type === "string") {
				typeString = 'text';
			} else if(change.question.type === "select"){
				typeString = 'select_multiple';
			} else if(change.question.type === "select1"){
				typeString = 'select_one';
			} else {
				typeString = change.question.type;
			}
			str = str.replace("%s2", '<span style="color:red;">' + htmlEncode(typeString) + "</span>");
			h[++idx] = str;

		} else if(change.type === "option" || change.changeType === "option") {	// deprecate checking of changeType
			/*
			 * Options added or deleted from the editor
			 */
			str = localise.set["ed_c_add_o"];
			var valueStr = '<span style="color:blue;">' + htmlEncode(change.option.value);
			if(change.option.labels && change.option.labels.length >= 1) {
				valueStr += ' (';
				valueStr += htmlEncode(change.option.labels[0].text);
				valueStr += ')';
			}
			valueStr += '</span>';
			str = str.replace("%s1", valueStr);
			str = str.replace("%s2", '<span style="color:blue;">' + htmlEncode(change.option.optionList) + '</span>');
			h[++idx] = str;
		}

	}  else if(change.action === "move")  {

		/*
		 * New questions or options
		 */
		h[++idx] = localise.set['c_moved'] + ' ';

		if(change.type === "question" || change.changeType === "question") {  // deprecate checking of changeType){

			h[++idx] = 'question <span style="color:blue;">';
			h[++idx] = htmlEncode(change.question.name);
			if(change.question.sourceSeq >= 0) {
				h[++idx] = '</span> from position <span style="color:red;">';
				h[++idx] = htmlEncode(change.question.sourceSeq);
				h[++idx] = '</span> in form ';
				h[++idx] = formName(forms, change.question.sourceFormIndex);
			} else {
				h[++idx] = '</span> from form ';
				h[++idx] = formName(forms, change.question.sourceFormIndex);
			}
			h[++idx] = '</span> to position <span style="color:red;">';
			h[++idx] = htmlEncode(change.question.seq);
			h[++idx] = '</span>';
			h[++idx] = ' in form ';
			h[++idx] = formName(forms, change.question.formIndex);


		} else if(change.type === "option") {

			h[++idx] = 'choice <span style="color:blue;">';
			h[++idx] = htmlEncode(change.option.value);
			if(change.option.labels && change.option.labels.length >= 1) {
				h[++idx] = ' (';
				h[++idx] = htmlEncode(change.option.labels[0].text);
				h[++idx] = ')';
			}
			h[++idx] = '</span>';
			h[++idx] = ' from choice list: <span style="color:blue;">';
			h[++idx] = htmlEncode(change.option.sourceOptionList);
			h[++idx] = '</span>';
			h[++idx] = ' to choice list: <span style="color:blue;">';
			h[++idx] = htmlEncode(change.option.optionList);
			h[++idx] = '</span>';
		}

	} else if(change.action === "delete")  {

		if(change.type === "question" || change.changeType === "question"){

			h[++idx] = localise.set["ed_c_del_q"];

			h[++idx] = ' <span style="color:blue;">';
			h[++idx] = htmlEncode(change.question.name);
			h[++idx] = '</span>';

		} else if(change.type === "option") {

			str = localise.set["ed_c_del_o"];
			var valueStr = '<span style="color:blue;">' + htmlEncode(change.option.value);
			if(change.option.labels && change.option.labels.length >= 1) {
				valueStr  += ' (';
				valueStr  += htmlEncode(change.option.labels[0].text);
				valueStr  += ')';
			}
			valueStr  += '</span>';
			str = str.replace("%s1", valueStr);
			str = str.replace("%s2", '<span style="color:blue;">' + htmlEncode(change.option.optionList) + '</span>');
			h[++idx] = str;
		}
	} else if(change.action === "set_required")  {
		if(change.msg.indexOf('not') < 0) {
			h[++idx] = localise.set["ed_c_sr"];
		} else {
			h[++idx] = localise.set["ed_c_snr"];
		}

	} else if(change.action === "upload_template")  {

		if(version > 1) {
			h[++idx] = localise.set["msg_survey_replaced"];
		} else {
			h[++idx] = localise.set["msg_survey_loaded"];
		}

	} else if(change.action === "role")  {

			h[++idx] = change.msg;

	} else {
		h[++idx] = htmlEncode(change.type);
		h[++idx] = ' ';
		h[++idx] = htmlEncode(change.name);
		h[++idx] = ' changed to: <span style="color:blue;">';
		h[++idx] = htmlEncode(change.newVal);
		h[++idx] = '</span>';
		h[++idx] = ' from: <span style="color:red;">';
		h[++idx] = htmlEncode(change.oldVal);
		h[++idx] = '</span>';
	}

	return h.join('');
}

// Translate types for use in change description
function translateType(input) {
	var output;
	if(input === "string") {
		output = "text";
	} else {
		output = input;
	}
	return output;
}

/*
 * Get the shared locations from the server
 */
function getLocations(callback) {

	var url="/surveyKPI/tasks/locations";

	addHourglass();
	$.ajax({
		url: url,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				if (typeof callback === "function") {
					callback(data);
				}
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					console.log("Error: Failed to get list of locations: " + err);
				}
			}
		}
	});

}

/*
 * update Location group list
 */
function refreshLocationGroups(tags, includeAll, currentGroup) {

	var g = undefined,
		h = [],
		idx = -1,
		i;

	var includeNfc = $('#includeNfc').prop('checked'),
		includeGeo = $('#includeGeo').prop('checked');

	if(tags) {
		for(i = 0; i < tags.length; i++) {
			if(includeAll || includeLocation(includeNfc, includeGeo, tags[i].uid, tags[i].lat, tags[i].lon)) {

				if (g != tags[i].group) {

					g = tags[i].group;
					if (typeof currentGroup === "undefined") {
						currentGroup = g;
					}

					if(includeAll) {
						if (currentGroup === g) {
							$('.location_group_list_sel').text(g);
						}
						h[++idx] = '<a class="dropdown-item" href="#">';
						h[++idx] = htmlEncode(g);
						h[++idx] = '</a>';
					} else {
						h[++idx] = '<option';
						if (currentGroup === g) {
							h[++idx] = ' selected';
						}
						h[++idx] = ' value="';
						h[++idx] = htmlEncode(g);
						h[++idx] = '">';
						h[++idx] = htmlEncode(g);
						h[++idx] = '</option>';
					}
				}
			}
		}
	}

	$('.location_group_list').empty().html(h.join(""));
	return currentGroup;
}

/*
 * Add the locations (NFC tags or geofence) to any drop down lists that use them
 */
function setLocationList(locns, current, currentGroup) {

	var h = [],
		idx = -1,
		i;

	if(locns && locns.length) {
		h[++idx] = '<option value="-1">';
		h[++idx] = localise.set["c_none"];
		h[++idx] = '</option>';
		for(i = 0; i < locns.length; i++) {
			if(locns[i].group === currentGroup) {
				h[++idx] = '<option value="';
				h[++idx] = i;
				h[++idx] = '">';
				h[++idx] = htmlEncode(locns[i].name);
				h[++idx] = '</option>';
			}
		}
	}

	$('.location_select').empty().append(h.join(""));
	$('.location_select').val(current);


}

/*
 * Test for whether or not a location should be shown in the resource page
 */
function includeLocation(includeNfc, includeGeo, uid, lat, lon) {
	var include = false;

	if(includeNfc && typeof uid !== 'undefined' && uid !== '') {
		include = true;
	}
	if(!include && includeGeo && lat != 0 && lon != 0) {
		include = true;
	}

	return include;
}

/*
 * Convert a timestamp in UTC to local time and return a date object
 */
function localTimeAsDate(utcTime) {
	var utcDate,
		localTime;

	if(utcTime) {
		if(utcTime.indexOf('+') > 0) {
			utcDate  = moment.utc(utcTime, 'YYYY-MM-DD HH:mm:ss Z').toDate();
		} else {
			utcDate  = moment.utc(utcTime, 'YYYY-MM-DD HH:mm:ss').toDate();
		}
		localTime = moment(utcDate);
	}
	return localTime;
}

/*
 * Convert a timestamp in UTC to local time
 */
function localTime(utcTime) {
	var utcDate,
		localTime;

	if(utcTime) {
		if(utcTime.indexOf('+') > 0) {
			utcDate  = moment.utc(utcTime, 'YYYY-MM-DD HH:mm:ss Z').toDate();
		} else {
			utcDate  = moment.utc(utcTime, 'YYYY-MM-DD HH:mm:ss').toDate();
		}
		localTime = moment(utcDate).format('YYYY-MM-DD HH:mm:ss');
	}
	return localTime;
}


function utcTime(localTime) {

	var utcTime,
		localDate;

	if(localTime) {
		localDate = moment(localTime).toDate();
		utcTime =  moment.utc(localDate).format('YYYY-MM-DD HH:mm:ss');
	}
	return utcTime;

}

function isLate(finish) {

	var late = false,
		current = new Date(),
		finishDate,
		localFinish;

	if(finish) {
		localFinish = localTime(finish);
		finishDate = new Date(localFinish);
		if(current > finishDate) {
			late = true;
		}
	}
	return late;

}

function downloadPdf(language, orientation, include_references, launched_only, sIdent, instanceId, pdfTemplateId) {

	/*
	 * Default the template to auto if the template dropdown has not been populated.
	 * The server takes pdftemplate as an int, so sending "undefined" gets a 404 from the
	 *  framework before the request reaches the application and its error handling
	 */
	if(typeof pdfTemplateId === "undefined" || pdfTemplateId === null || pdfTemplateId === "") {
		pdfTemplateId = -2;		// auto
	}

	var docURL = "/surveyKPI/pdf/" + sIdent
		+ "?language=" + language
		+ "&instance=" + instanceId
		+ "&pdftemplate=" + pdfTemplateId
		+ "&tz=" + globals.gTimezone;
	if(orientation === "landscape") {
		docURL += "&landscape=true";
	}
	if(include_references) {
		docURL += "&reference_surveys=true";
	}
	if(launched_only) {
		docURL += "&launched_only=true";
	}

	downloadFile(docURL);
}

function formItemsURL(form, getFeatures, mustHaveGeom, start_key, rec_limit, bBad, filter, dateId, startDate,
	endDate, advanced_filter, tz, inc_ro, geomFormQuestions, dateRange) {
	var url = "/surveyKPI/items/";
	url += form;
	var sep = "?";
	if(getFeatures === "no") {
		url += sep + "feats=no";
		sep = "&";
	}
	if(mustHaveGeom === "no") {
		url += sep + "mustHaveGeom=no";
		sep = "&";
	}
	url += sep + "start_key=" + start_key;
	if(rec_limit) {
		url += "&rec_limit=" + rec_limit;
	}
	if(bBad) {
		url += "&get_bad=true";
	}
	if(inc_ro) {
		url += "&inc_ro=true";
	}
	if(typeof filter !== "undefined") {
		url += "&filter=" + encodeURIComponent(filter);
	}
	if(typeof dateId !== "undefined" && dateId) {
		url += "&dateId=" + dateId;
	}
	if(typeof startDate !== "undefined" && startDate) {
		url += "&startDate=" + startDate;
	}
	if(typeof endDate !== "undefined" && endDate) {
		url += "&endDate=" + endDate;
	}
	if(typeof advanced_filter !== "undefined" && advanced_filter.length > 0) {
		url += "&advanced_filter=" + encodeURIComponent(advanced_filter);
	}
	if(geomFormQuestions && geomFormQuestions.length > 0) {
		var qList = "";
		for(var gfq = 0; gfq < geomFormQuestions.length; gfq++) {
			if(gfq > 0) { qList += ","; }
			qList += geomFormQuestions[gfq].question;
		}
		url += "&geom_questions=" + encodeURIComponent(qList);
	}
	if(tz) {
		url += "&tz=" + encodeURIComponent(tz);
	}
	if(dateRange) {
		url += "&dateRange=" + encodeURIComponent(dateRange);
	}
	return url;
}

/*
 * The parameters that group a map's records by region, grid:{id}, overlay:{id}:{match question},
 * shape:{survey ident}:{question}:{label question}
 * or, saved before polygons could come from another survey of the bundle, shape:{question}:{label question}
 * Other values, such as the table names regions used to have, group nothing
 */
function regionParams(region) {
	var parts = (region || "").split(":"),
		survey, question, label;
	if(parts[0] === "grid" && /^[0-9]+$/.test(parts[1])) {
		return "&regionId=" + parts[1];
	} else if(parts[0] === "overlay" && /^[0-9]+$/.test(parts[1])) {
		// overlay:{id}:{question matched to the overlay's names}, matched by location without a question
		return "&regionOverlay=" + parts[1] + (parts[2] ? "&regionMatch=" + encodeURIComponent(parts[2]) : "");
	} else if(parts[0] === "shape") {
		if(parts.length >= 4) {
			survey = parts[1];
			question = parts[2];
			label = parts[3];
		} else {
			question = parts[1];
			label = parts[2];
		}
		if(question) {
			return (survey ? "&regionSurvey=" + encodeURIComponent(survey) : "") +
				"&regionShape=" + encodeURIComponent(question) +
				(label ? "&regionLabel=" + encodeURIComponent(label) : "");
		}
	}
	return "";
}

function resultsURL(sId, qId, dateId, groupId, groupType, region, fn, lang, timeGroup,
	startDate, endDate, qId_is_calc, filter, advanced_filter, geomFormQuestions,
	selectedGeomQuestion, dateRange) {

	var url = "/surveyKPI/results/";
	url += sId;
	url += "?qId=" + qId;

	if(dateId != null) {
		url += "&dateId=" + dateId;
	}
	if(groupId != null && groupId != "-1") {
		url += "&groupId=" + groupId;

		if(groupType != null) {
			url += "&group_t=" + groupType;
		}
	}
	url += regionParams(region);
	if(fn) {
		url += "&fn=" + fn;
	} else {
		url += "&fn=percent";
	}

	if(lang) {
		url += "&lang=" + lang;
	} else {
		url += "&lang=eng";
	}

	if(typeof timeGroup !== "undefined") {
		url+= "&timeGroup=" + timeGroup;
	}

	if(typeof startDate !== "undefined" && startDate.length > 0) {
		url+= "&startDate=" + startDate;
	}

	if(typeof endDate !== "undefined" && endDate.length > 0) {
		url+= "&endDate=" + endDate;
	}

	if(qId_is_calc) {
		url+= "&qId_is_calc=true";
	}

	if(typeof filter !== "undefined") {
		url+= "&filter=" + encodeURIComponent(filter);
	}

	if(typeof advanced_filter !== "undefined") {
		url+= "&advanced_filter=" + encodeURIComponent(advanced_filter);
	}

	if(selectedGeomQuestion) {
		url+= "&selected_geom_question=" + encodeURIComponent(selectedGeomQuestion);
	}

	if(dateRange) {
		url+= "&dateRange=" + encodeURIComponent(dateRange);
	}

	return url;
}

function userItemsURL(view, start_key, rec_limit, dateId, startDate, endDate, tz, dateRange) {
	var url = "/surveyKPI/items/user/" + view.uId + "?start_key=" + start_key;
	if(rec_limit) { url += "&rec_limit=" + rec_limit; }
	if(dateId != null) { url += "&dateId=" + dateId; }
	if(typeof startDate !== "undefined" && startDate.length > 0) { url += "&startDate=" + startDate; }
	if(typeof endDate !== "undefined" && endDate.length > 0) { url += "&endDate=" + endDate; }
	if(tz) { url += "&tz=" + encodeURIComponent(tz); }
	if(dateRange) { url += "&dateRange=" + encodeURIComponent(dateRange); }
	return url;
}

function userLocationsItemsURL(view, start_key, rec_limit, tz) {
	var url = "/surveyKPI/items/user_locations/" + globals.gCurrentProject + "?start_key=" + start_key;
	if(rec_limit) { url += "&rec_limit=" + rec_limit; }
	if(tz) { url += "&tz=" + encodeURIComponent(tz); }
	return url;
}

function downloadFile(url) {

	url += addCacheBuster(url);
	var $iframe = $("<iframe style='display: none;'></iframe>").attr("src", url);
	$("body").append($iframe);
	// Check for errors allow 5 seconds for an error to be returned
	setTimeout(function () {
		downloadFileErrorCheck($iframe);
	}, 5000);
}

// Show an error generated by file download
function downloadFileErrorCheck($iframe) {

	var msg;

	if(!$iframe || $iframe.length === 0) {
		$iframe = $("iframe").last();		// Called without an iframe, use the most recent one
	}
	try {
		msg = $iframe.contents().find('body').html();
	} catch (e) {
		return;			// The response cannot be read, assume the download worked
	}

	if(handleLogout(msg)) {		// handleLogout matches on the raw html of a container error page
		var text = errorMessageText(msg);
		if(text.length > 0) {
			alert(text);
		}
	}
}

/*
 * Convert the body of a failed file download into text that can be shown in an alert
 *
 * The body is either a message from the application, prefixed with "Error:", or, when the
 *  request did not reach the application, an html error page generated by the container.
 *  Show the heading of an error page rather than its markup, which is neither readable nor
 *  safe to pass on as html
 */
function errorMessageText(msg) {

	var text = msg;

	if(!text) {
		return "";
	}

	if(text.indexOf("<") >= 0 || text.indexOf("&") >= 0) {		// Markup, or a message the server encoded
		try {
			// DOMParser is used rather than jquery so that nothing in the response is run or loaded
			var doc = new DOMParser().parseFromString(text, "text/html");
			var heading = doc.querySelector("h1, h2, h3");
			text = heading ? heading.textContent : doc.body.textContent;
		} catch (e) {
			text = text.replace(/<[^>]*>/g, " ");	// DOMParser is unavailable, drop the tags
		}
	}

	text = text.replace(/\s+/g, " ").trim();
	if(text.indexOf("Error:") === 0) {
		text = text.substring(6).trim();		// Jump over "Error:"
	}
	return text;
}

/*
 * Post data to be converted into a file
 */
function generateFile(url, filename, format, mime, data, sId, groupSurvey, title, project, charts, chartData, settings, tz, form) {

	var fd = new FormData();
	fd.append("sId", sId);
	fd.append("format", format);
	if(groupSurvey) {
		fd.append("groupSurvey", groupSurvey)
	}
	if(form) {
		fd.append("form", form);
	}
	if(data) {
		var blob = new Blob([JSON.stringify(data)], { type: 'text/plain' });
		var file = new File([blob], "foo.txt", {type: "text/plain"});
		fd.append("data", file);
		//fd.append("data", JSON.stringify(data));
	}
	if(title) {
		fd.append("title", title);
	}
	if(project) {
		fd.append("project", project);
	}
	if(charts) {
		fd.append("charts", JSON.stringify(charts));
	}
	if(chartData) {
		fd.append("chartData", JSON.stringify(chartData));
	}
	if(settings) {
		fd.append("settings", JSON.stringify(settings));
	}
	if(tz) {
		fd.append("tz",JSON.stringify(tz));
	}

	var xhr = new XMLHttpRequest();
	url += addCacheBuster(url);
	xhr.open('POST', url, true);
	xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
	xhr.responseType = 'blob';

	xhr.onload = function(e) {
		if(handleLogout(xhr.responseURL)) {
			if (this.status == 200) {
				// get binary data as a response
				var blob = new Blob([this.response], {type: mime});
				var downloadUrl = URL.createObjectURL(blob);
				var a = document.createElement("a");
				a.href = downloadUrl;
				a.download = filename;
				document.body.appendChild(a);
				a.click();
				setTimeout(function () {
					document.body.removeChild(a);
					window.URL.revokeObjectURL(url);
				}, 100);
			} else {
				alert(localise.set["c_error"] + ": " + this.statusText);
			}
		}
	};

	xhr.onerror = function(e) {
		if(handleLogout(this)) {
			alert("Error: Upload Failed");
		}
	}

	xhr.send(fd);

}

/*
 * Get the currently selected rows of datatable data as a json array
 * Also convert the JSON object into an array of Key values pairs. This allows easy converion
 * to a java object on the server
 */
function getTableData(table, columns, format) {

	var rows = table.rows({
		order:  'current',  // 'current', 'applied', 'index',  'original'
		page:   'all',      // 'all',     'current'
		search: 'applied',     // 'none',    'applied', 'removed'
	}).data();

	var data = [],
		cols = [],
		i, j;

	for(i = 0; i < rows.length; i++) {
		cols = [];
		for(j = 0; j < columns.length; j++) {
			if(format === "xlsx" || !columns[j].hide) {
				var k = columns[j].displayName;
				var v = rows[i][columns[j].column_name];

				if (typeof v !== "string") {
					v = JSON.stringify(v);
				}
				cols.push({
					k: k,
					v: v
				})
			}
		}
		data.push(cols);
	}

	return data;


}

/*
 * Get server settings
 */
function getMapboxDefault(callback, param) {

	if(!globals.gMapboxDefault) {
		addHourglass();
		$.ajax({
			url: '/surveyKPI/server/mapbox',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					globals.gMapboxDefault = data;
					if (typeof callback === "function") {
						callback(param);
					}
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["error"] + ": " + err);
					}
				}
			}
		});
	} else {
		if(typeof callback === "function") {
			callback(param);
		}
	}
}


/*
 * Get google map api key
 */
function getGoogleMapApi(callback, map) {

	console.log("getGoogleMapApi");

	if(!window.smapLoadedGMaps && !window.smapGMapsLoading) {
		console.log("about to call server");

		window.smapGMapsLoading = true;

		window.smapGMapsToLoad = [];
		window.smapGMapsToLoad.push({
			fn: callback,
			locn: map
		});

		addHourglass();
		$.ajax({
			url: '/surveyKPI/server/googlemaps',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					console.log("Retrieved map keys from server");

					var gElement = document.createElement('script');
					var key = "";
					if (data) {
						key = "?key=" + data;
					}
					//gElement.src = "//maps.google.com/maps/api/js?v=3.6&amp";
					gElement.src = "https://maps.googleapis.com/maps/api/js" + key;
					if (typeof callback === "function") {
						gElement.onload = onLoad;
					}
					document.getElementsByTagName('head')[0].appendChild(gElement);

					function onLoad() {

						var i;

						window.smapGMapsLoading = false;
						window.smapLoadedGMaps = true;

						console.log("Google map loaded");

						for (i = 0; i < window.smapGMapsToLoad.length; i++) {
							console.log("map callback");
							window.smapGMapsToLoad[i].fn(window.smapGMapsToLoad[i].locn);
						}
						delete window.smapGMapsToLoad;
					}
				}

			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["error"] + " " + err);
					}
				}
			}
		});

	} else if(window.smapLoadedGMaps) {
		console.log("Already loaded calling map callback");
		callback(map);
	} else {
		console.log("Adding callback to queue");
		window.smapGMapsToLoad.push({
			fn: callback,
			locn: map
		});
	}
}

/*
 * Add google layers to a map
 */
function addGoogleMapLayers(map) {
	try {
		map.addLayer(new OpenLayers.Layer.Google("Google Satellite",{type: google.maps.MapTypeId.SATELLITE, 'sphericalMercator': true, numZoomLevels: 22}));
		map.addLayer(new OpenLayers.Layer.Google("Google Maps",{type: google.maps.MapTypeId.ROADMAP, 'sphericalMercator': true, numZoomLevels: 22}));
		map.addLayer(new OpenLayers.Layer.Google("Google Hybrid",{type: google.maps.MapTypeId.HYBRID, 'sphericalMercator': true, numZoomLevels: 22}));
	} catch (err) {
		// Fail silently, the user may not want google maps - this is probably caused by a missing maps api key
	}
}

/*
 * Get the list of available roles from the server
 */
function getRoles(callback) {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/role/roles",
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gRoleList = data;
				if (typeof callback === "function") {
					callback();
				}
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["msg_err_get_r"] + " " + err);
				}
			}
		}
	});
}

/*
 * Get the list of available case management settings from the server
 */
function getCms(callback) {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/cases/settings/" + globals.gCurrentSurvey,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gCmSettings = data;
				if (typeof callback === "function") {
					callback();
				}
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["msg_err_get_r"] + " " + err);
				}
			}
		}
	});
}

/*
 * Clean the filename so that it can be passed in a URL
 */
function cleanFileName(filename) {

	var n;

	n = filename.replace(/\//g, '_');	// remove slashes from the filename
	n = n.replace(/[#?&]/g, '_');		// Remove other characters that are not wanted
	n = n.replace("'", "", 'g');		// Remove apostrophes

	return n;
}

/*
 * Add a list of forms to pick from during export
 */
function addFormPickList(sMeta, checked_forms) {

	var h = [],
		idx = -1,
		i;

	// Start with the top level form
	for(i = 0; i < sMeta.forms.length; i++) {
		if(sMeta.forms[i].p_id == 0) {
			$(".osmforms").html(addFormToList(sMeta.forms[i], sMeta, 0, true, false, checked_forms));
			$(".selectforms").html(addFormToList(sMeta.forms[i], sMeta, 0, false, false, checked_forms));
			$(".shapeforms,.taforms,.shapeforms_bs4").html(addFormToList(sMeta.forms[i], sMeta, 0, true, true, checked_forms));
		}
	}

	$("button",".selectforms").click(function() {
		var $this = $(this),
			$check = $this.parent().find("input"),
			val,
			val_array = [];

		val = $check.val();
		val_array= val.split(":");
		if(val_array.length > 1) {
			if(val_array[1] === "true") {
				$check.val(val_array[0] + ":false");
				$this.text("Pivot");
			} else {
				$check.val(val_array[0] + ":true");
				$this.text("Flat");
			}
			$this.toggleClass('exportflat');
			$this.toggleClass('exportpivot');
		}

		return false;
	});
}

/*
 * Add a list of date questions to pick from
 */
function addDatePickList(sMeta, currentDate) {

	var h = [],
		idx = -1,
		i,
		value,
		key;

	if(sMeta && sMeta.dates) {
		for(i = 0; i < sMeta.dates.length; i++) {

			key = sMeta.dates[i].name;

			h[++idx] = '<option value="';
			h[++idx] = sMeta.dates[i].id;
			h[++idx] = '">';
			if(key === "Upload Time" || key === "_start" || key === "_end") {
				key = localise.set[key];
			} else if(key === "Scheduled Start") {
				key = localise.set["c_scheduled"]
			}
			h[++idx] = htmlEncode(key);
			h[++idx] = '</option>';

		}

		$(".date_question").empty().html((h.join('')));

		if(typeof currentDate !== "undefined" && currentDate != 0) {
			value = currentDate;
		} else {
			value = $("#settings_date_question").val();
		}
	}
}

/*
 * Add a list of geometry questions to pick from
 */
function addGeomPickList(sMeta) {

	var h = [],
		k = [],
		idx = -1,
		i, j,
		value,
		theForm;

	if(sMeta && sMeta.forms) {
		for(i = 0; i < sMeta.forms.length; i++) {

			theForm = sMeta.forms[i];

			k[++idx] = h[++idx] = '<div class="exportcontrol showshape showosm mb-2">';
			k[++idx] = h[++idx] = '<label class="form-label">' + htmlEncode(theForm.form) + '</label>';
			h[++idx] = '<select class="geomSelect form-select" id="geomForm_' + theForm.f_id;            // export only
			k[++idx] = '<select class="geomSelect form-select" id="geomSettingsForm_' + theForm.f_id;    // Settings only
			k[++idx] = h[++idx] = '" data-form="' + theForm.f_id + '">';
			if(theForm.geomQuestions) {
				for(j = 0; j < theForm.geomQuestions.length; j++) {
					k[++idx] = h[++idx] = '<option value="';
					k[++idx] = h[++idx] = theForm.geomQuestions[j];
					k[++idx] = h[++idx] = '">';
					k[++idx] = h[++idx] = htmlEncode(theForm.geomQuestions[j]);
					k[++idx] = h[++idx] = '</option>';
				}
			}
			k[++idx] = h[++idx] = '</select>';
			k[++idx] = h[++idx] = '</div>';

		}

		$(".geomselect_export").empty().html((h.join('')));
		$(".geomselect_settings").empty().html((k.join('')));

		shapeFormsChanged();

	}
}

function shapeFormsChanged() {
	var formId = getSelectedForm('.shapeforms', true);
	if(formId) {
		$('.geomSelect', '.geomselect_export').prop('disabled', true);
		$('#geomForm_' + formId, '.geomselect_export').prop('disabled', false);
	}
}

function getSelectedForm($forms, ignoreError) {
	var forms = $(':radio:checked', $forms).map(function() {
		return this.value;
	}).get();
	if(forms.length === 0) {
		if(!ignoreError) {
			alert(window.localise.set["msg_one_f2"]);
		}
		return 0;
	}
	return forms[0];
}

function addFormToList(form, sMeta, offset, osm, set_radio, checked_forms) {

	var h = [],
		idx = -1,
		i,
		type,
		checked,
		depth = offset / 20,
		msClass = depth > 0 ? ' ms-' + Math.min(depth * 2 + 1, 5) : '',
		inputId = 'osmform_' + form.f_id;

	if (set_radio) {
		type = "radio";
	} else {
		type = "checkbox";
	}

	// Set checked value based on previous selections
	if(set_radio && offset == 0) {
		checked = 'checked="checked"';
	} else {
		if (offset == 0 && (!checked_forms || checked_forms.length == 0)) {
			checked = 'checked="checked"';
		} else {
			checked = '';
		}
	}
	if(checked_forms && checked_forms.length > 0) {
		for(i = 0; i < checked_forms.length; i++) {
			if(form.f_id == checked_forms[i]) {
				checked = 'checked="checked"';
				break;
			}
		}
	}

	h[++idx] = '<div class="form-check' + msClass + '">';
	h[++idx] = '<input class="osmform form-check-input" type="' + type + '" ' + checked + ' name="osmform" id="' + inputId + '" value="';
	h[++idx] = form.f_id;
	if(!osm) {
		h[++idx] = ':false">';
	} else {
		h[++idx] = '">';
	}
	h[++idx] = '<label class="form-check-label" for="' + inputId + '">';
	h[++idx] = htmlEncode(form.form);
	h[++idx] = '</label>';
	if(form.p_id != 0 && !osm) {
		h[++idx] = ' <button class="btn btn-sm btn-outline-secondary ms-2 exportpivot">' + localise.set["c_pivot"] + '</button>';
	}
	h[++idx]= '</div>';

	// Add the children (recursively)
	for(i = 0; i < sMeta.forms.length; i++) {
		if(sMeta.forms[i].p_id != 0  && sMeta.forms[i].p_id == form.f_id) {
			h[++idx] = addFormToList(sMeta.forms[i], sMeta, offset + 20, osm, set_radio, checked_forms);
		}
	}

	return h.join('');
}

function getViewLanguages(view) {

	if(view.sId != -1) {
		var url = languageListUrl(view.sId);
		$.getJSON(url, function(data) {
			globals.gSelector.setSurveyLanguages(view.sId, data);
			setSurveyViewLanguages(data, view.lang, '#settings_language', false);
			setSurveyViewLanguages(data, view.lang, '#export_language', true);
		});
	}

}

function validateEmails(emails) {
	var valid = true,
		i;
	if(emails && emails.trim().length > 0) {
		var emailArray = emails.split(",");
		for (i = 0; i < emailArray.length; i++) {
			var validEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+.[A-Z]{2,4}/igm;
			if (!validEmail.test(emailArray[i])) {
				valid = false;
				break;
			}
		}
	}
	return valid;
}

/*
 * Get the roles for a survey
 */
function getSurveyRoles(sId, selectedRoles, setall, onlypriv) {

	if (!gTasks.cache.surveyRoles[sId]) {
		addHourglass();
		var url = "/surveyKPI/role/survey/" + sId + "?enabled=true";
		if(onlypriv) {
			url += "&onlypriv=true";
		}
		$.ajax({
			url: url,
			dataType: 'json',
			cache: false,
			success: function (data) {
				removeHourglass();
				if(handleLogout(data)) {
					var savedSelectedRoles = selectedRoles;
					gTasks.cache.surveyRoles[sId] = data;
					showRoles(gTasks.cache.surveyRoles[sId], savedSelectedRoles);
				}
			},
			error: function (xhr, textStatus, err) {

				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						console.log("Error: Failed to get roles for a survey: " + err);
					}
				}
			}
		});
	} else {
		showRoles(gTasks.cache.surveyRoles[sId], selectedRoles, setall);
	}
}

/*
 * Show the roles
 */
function showRoles(data, selectedRoles, setall) {

	var h = [],
		idx = -1,
		i,
		selId,
		selList = [];

	$('.role_select_roles').empty();
	if (data.length > 0) {
		for (i = 0; i < data.length; i++) {
			h[++idx] = '<div class="col-sm-10 form-check form-check ms-2 mb-1">'
			h[++idx] = '<input type="checkbox"';
			selId = 'rolesel_' + i;
			h[++idx] = ' id="' + selId + '"';
			if(setall || roleSelected(data[i].id, selectedRoles)) {
				selList.push(selId);
			}
			h[++idx] = ' class="form-check-input" value="';
			h[++idx] = data[i].id;
			h[++idx] = '">';

			h[++idx] = '<label class="form-check-label"';
			h[++idx] = ' for="rolesel_' + i + '">';
			h[++idx] = 	htmlEncode(data[i].name);
			h[++idx] = '</label>';
			h[++idx] = '</div>';
		}
		$('.role_select').show();
		$('.role_select_roles').empty().append(h.join(''));
		for(i = 0; i < selList.length; i++) {
			selId = selList[i];
			$('#' + selId).prop('checked', true);
		}
	}
}

function roleSelected(roleId, selectedRoles) {
	var sel = false;
	if(selectedRoles) {
		for(var i = 0; i < selectedRoles.length; i++) {
			if(selectedRoles[i].id == roleId) {
				sel = true;
				break;
			}
		}
	}
	return sel;
}

 /*
  * Get all the surveys that a user can access
  */
function getAccessibleSurveys($elem, includeNone, includeBlocked, groupsOnly, includeSelf) {

	var url="/surveyKPI/surveys";
	var hasParam = false;
	if(includeBlocked) {
		url += hasParam ? '&' : '?';
		url += 'blocked=true';
		hasParam = true;
	}
	if(groupsOnly) {
		url += hasParam ? '&' : '?';
		url += 'groups=true';
		hasParam = true;
	}

	addHourglass();
	$.ajax({
		url: url,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				var h = [],
					idx = -1,
					i;

				if (includeNone) {
					h[++idx] = '<option value="">';
					h[++idx] = localise.set["c_none"]
					h[++idx] = '</option>';
				}

				if (includeSelf) {
					h[++idx] = '<option value="self">';
					h[++idx] = localise.set["c_self"]
					h[++idx] = '</option>';
				}
				for (i = 0; i < data.length; i++) {
					h[++idx] = '<option value="';
					h[++idx] = htmlEncode(data[i].ident);
					h[++idx] = '">';
					h[++idx] = htmlEncode(data[i].projectName);
					h[++idx] = ' : ';
					h[++idx] = htmlEncode(data[i].displayName);
					h[++idx] = '</option>';
				}
				$elem.empty().append(h.join(''));
			}

		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					console.log("Error: Failed to get list of surveys: " + err);
				}
			}
		}
	});
}

/*
 * Get all the csv files that a user can access
 */
function getAccessibleSpLists($elem, includeNone) {
	addHourglass();
	$.ajax({
		url: '/surveyKPI/sharepoint/listmaps',
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gSpListMaps = data;
				var h = [], idx = -1;
				if(includeNone) {
					h[++idx] = '<option value="">';
					h[++idx] = localise.set["c_none"];
					h[++idx] = '</option>';
				}
				for(var i = 0; i < data.length; i++) {
					h[++idx] = '<option value="';
					h[++idx] = htmlEncode(data[i].smap_name);
					h[++idx] = '">';
					h[++idx] = htmlEncode(data[i].smap_name);
					h[++idx] = '</option>';
				}
				$elem.empty().append(h.join(''));
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if(xhr.readyState == 0 || xhr.status == 0) { return; }
				console.log("Error: Failed to get sharepoint list maps: " + err);
			}
		}
	});
}

/*
 * The DHIS2 reference data resources this organisation has set up
 */
function getAccessibleDhis2Resources($elem, includeNone) {
	addHourglass();
	$.ajax({
		url: '/surveyKPI/dhis2/maps',
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gDhis2Maps = data;
				var h = [], idx = -1;
				if(includeNone) {
					h[++idx] = '<option value="">';
					h[++idx] = localise.set["c_none"];
					h[++idx] = '</option>';
				}
				for(var i = 0; i < data.length; i++) {
					h[++idx] = '<option value="';
					h[++idx] = htmlEncode(data[i].smap_name);
					h[++idx] = '">';
					h[++idx] = htmlEncode(data[i].smap_name);
					h[++idx] = '</option>';
				}
				$elem.empty().append(h.join(''));
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if(xhr.readyState == 0 || xhr.status == 0) { return; }
				console.log("Error: Failed to get DHIS2 resources: " + err);
			}
		}
	});
}

/*
 * The columns of a DHIS2 resource, read from the data already synchronised rather than from
 * DHIS2, so this works whether or not the instance is reachable at the time
 */
function getColumnsInDhis2Resource($elem, $elem_multiple, smapName, includeNone, callback) {
	var map = globals.gDhis2Maps ? globals.gDhis2Maps.find(function(m) { return m.smap_name === smapName; }) : null;
	if(!map) {
		if($elem) $elem.empty();
		if($elem_multiple) { $elem_multiple.empty(); $elem_multiple.multiselect('rebuild'); }
		if(typeof callback === 'function') callback();
		return;
	}
	addHourglass();
	$.ajax({
		url: '/surveyKPI/dhis2/maps/' + map.id + '/data',
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				var h = [], hm = [], idx = -1, idx_m = -1;
				if(includeNone) {
					h[++idx] = '<option value="">';
					h[++idx] = localise.set["c_none"];
					h[++idx] = '</option>';
				}
				((data && data.columns) || []).forEach(function(c) {
					hm[++idx_m] = h[++idx] = '<option value="';
					hm[++idx_m] = h[++idx] = htmlEncode(c);
					hm[++idx_m] = h[++idx] = '">';
					hm[++idx_m] = h[++idx] = htmlEncode(c);
					hm[++idx_m] = h[++idx] = '</option>';
				});
				if($elem) $elem.empty().append(h.join(''));
				if($elem_multiple) {
					$elem_multiple.empty().append(hm.join(''));
					$elem_multiple.multiselect('deselectAll', false);
					$elem_multiple.multiselect('rebuild');
				}
				if(typeof callback === 'function') callback();
			}
		},
		error: function(xhr) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if(xhr.readyState !== 0 && xhr.status !== 0 && xhr.status !== 401) {
					console.log("Error loading DHIS2 resource columns: " + xhr.responseText);
				}
			}
		}
	});
}

function getQuestionsInSpList($elem, $elem_multiple, smapName, includeNone, callback) {
	var map = globals.gSpListMaps ? globals.gSpListMaps.find(function(m) { return m.smap_name === smapName; }) : null;
	if(!map) {
		if($elem) $elem.empty();
		if($elem_multiple) { $elem_multiple.empty(); $elem_multiple.multiselect('rebuild'); }
		if(typeof callback === 'function') callback();
		return;
	}
	addHourglass();
	$.ajax({
		url: '/surveyKPI/server/sharepoint/lists/' + encodeURIComponent(map.list_title) + '/fields',
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				var h = [], hm = [], idx = -1, idx_m = -1;
				if(includeNone) {
					h[++idx] = '<option value="">';
					h[++idx] = localise.set["c_none"];
					h[++idx] = '</option>';
				}
				(data || []).forEach(function(f) {
					hm[++idx_m] = h[++idx] = '<option value="';
					hm[++idx_m] = h[++idx] = htmlEncode(f.internalName);
					hm[++idx_m] = h[++idx] = '">';
					hm[++idx_m] = h[++idx] = htmlEncode(f.displayName);
					hm[++idx_m] = h[++idx] = '</option>';
				});
				if($elem) $elem.empty().append(h.join(''));
				if($elem_multiple) {
					$elem_multiple.empty().append(hm.join(''));
					$elem_multiple.multiselect('deselectAll', false);
					$elem_multiple.multiselect('rebuild');
				}
				if(typeof callback === 'function') callback();
			}
		},
		error: function(xhr) {
			removeHourglass();
			if(xhr.readyState !== 0 && xhr.status !== 0 && xhr.status !== 401) {
				console.log("Error loading SharePoint fields: " + xhr.responseText);
			}
		}
	});
}

function getAccessibleCsvFiles($elem, includeNone, surveyId) {

	var url="/surveyKPI/shared/csv/files";
	if(surveyId && surveyId > 0) {
		url += "?survey_id=" + surveyId;     // Also include CSV files uploaded for this survey
	}

	addHourglass();
	$.ajax({
		url: url,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gCsvFiles = data;
				var h = [],
					idx = -1,
					i;

				if (includeNone) {
					h[++idx] = '<option value="">';
					h[++idx] = localise.set["c_none"]
					h[++idx] = '</option>';
				}
				for (i = 0; i < data.length; i++) {
					h[++idx] = '<option value="';
					h[++idx] = i;
					h[++idx] = '">';
					h[++idx] = htmlEncode(data[i].filename);
					h[++idx] = '</option>';
				}
				$elem.empty().append(h.join(''));
			}

		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					console.log("Error: Failed to get list of csv files: " + err);
				}
			}
		}
	});
}

 /*
  * Get the questions in a survey
  */
function isValueBearingType(type, name) {
	// instanceID and instanceName can be stored as "note" type in some surveys due to
	// XML import behaviour, but they do contain data and must always be selectable
	if (name === 'instanceID' || name === 'instanceName') return true;
	return type !== "begin group" && type !== "end group" && type !== "begin repeat" && type !== "end repeat" && type !== "note";
}

function getQuestionsInSurvey($elem, $elem_multiple, sIdent, includeNone, textOnly, callback, includeHrk, value, valueOnly) {

	function populateElement($elem, $elem_multiple, data) {
		var h = [],
			hm = [],
			idx = -1,
			idx_m = -1,
			i,
			setValueFn = callback,
		    setValue = value;

		if (includeNone) {
			h[++idx] = '<option value="0">';
			h[++idx] = localise.set["c_none"];
			h[++idx] = '</option>';
		}
		if (includeHrk) {
			hm[++idx_m] = h[++idx] = '<option value="_hrk">';
			hm[++idx_m] = h[++idx] = localise.set["ed_hrk"];
			hm[++idx_m] = h[++idx] = '</option>';

			hm[++idx_m] = h[++idx] = '<option value="_assigned">';
			hm[++idx_m] = h[++idx] = localise.set["t_assigned"];
			hm[++idx_m] = h[++idx] = '</option>';
		}
		for (i = 0; i < data.length; i++) {
			if((!textOnly || isTextStorageType(data[i].type)) && (!valueOnly || isValueBearingType(data[i].type, data[i].name))) {
				hm[++idx_m] = h[++idx] = '<option value="';
				hm[++idx_m] = h[++idx] = data[i].name;
				hm[++idx_m] = h[++idx] = '">';
				hm[++idx_m] = h[++idx] = htmlEncode(data[i].name);
				hm[++idx_m] = h[++idx] = '</option>';
			}
		}
		if($elem) {
			$elem.empty().append(h.join(''));
		}
		if($elem_multiple) {
			$elem_multiple.empty().append(hm.join(''));
			$elem_multiple.multiselect('deselectAll', false);
			$elem_multiple.multiselect('rebuild');
		}

		if(typeof setValueFn === "function") {
			setValueFn();
		} else if(setValue) {
			if($elem) {
				$elem.val(setValue);
			}
		}
	}

	if(sIdent === 'self') {
		var selfQuestions = [{name: 'instanceID', type: 'string'}].concat(
			globals.model.survey.forms[globals.gFormIndex].questions || []);
		populateElement($elem, $elem_multiple, selfQuestions);
	} else if(gCache[sIdent]) {
		populateElement($elem, $elem_multiple, gCache[sIdent]);
	} else {
		if (sIdent && sIdent !== "0" && sIdent !== '' && sIdent !== '_none') {
			addHourglass();
			$.ajax({
				url: "/surveyKPI/questionListIdent/" + sIdent + "/none?inc_meta=true",
				dataType: 'json',
				cache: false,
				success: function (data) {
					removeHourglass();
					if(handleLogout(data)) {
						var theIdent = sIdent;
						var $theElem = $elem;
						var $theElemMultiple = $elem_multiple;

						gCache[theIdent] = data;
						populateElement($theElem, $theElemMultiple, data);
					}
				},
				error: function (xhr, textStatus, err) {
					removeHourglass();
					if(handleLogout(xhr.responseText)) {
						if (xhr.readyState == 0 || xhr.status == 0) {
							return;  // Not an error
						} else {
							alert(localise.set["msg_err_get_q"] + ": " + err);
						}
					}
				}
			});
		} else {
			if (includeNone) {
				if($elem) {
					$elem.empty().append('option value="0">' + localise.set["c_none"] + '</option>');
				}
				if($elem_multiple) {
					$elem_multiple.empty().append('option value="0">' + localise.set["c_none"] + '</option>');
					$elem_multiple.multiselect('rebuild');
				}
			}
		}
	}

}

function getQuestionsInCsvFile($elem, $elem_multiple, index, includeNone) {
	var h = [],
		hm = [],
		idx = -1,
		idx_m = -1,
		i;

	if(globals.gCsvFiles[index]) {
		var data = globals.gCsvFiles[index].headers;

		if (includeNone) {		// Only include select none for single selects
			h[++idx] = '<option value="">';
			h[++idx] = localise.set["c_none"];
			h[++idx] = '</option>';
		}
		for (i = 0; i < data.length; i++) {
			hm[++idx_m] = h[++idx] = '<option value="';
			hm[++idx_m] = h[++idx] = data[i].fName;
			hm[++idx_m] = h[++idx] = '">';
			hm[++idx_m] = h[++idx] = htmlEncode(data[i].fName);
			hm[++idx_m] = h[++idx] = '</option>';
		}
		if ($elem) {
			$elem.empty().append(h.join(''));
		}
		if ($elem_multiple) {
			$elem_multiple.empty().append(hm.join(''));
			$elem_multiple.multiselect('deselectAll', false)
			$elem_multiple.multiselect('rebuild');
		}
	}
}

/*
 * Get the questions in a survey
 */
function getGroupQuestionsInSurvey($elem, sIdent) {

	function populateElement($elem, data) {
		var h = [],
			idx = -1,
			i;

		h[++idx] = '<option data-type="" value="">';
		h[++idx] = localise.set["c_none"];
		h[++idx] = '</option>';

		for (i = 0; i < data.length; i++) {
			h[++idx] = '<option data-type="';
			h[++idx] = data[i].type;
			h[++idx] = '" value="';
			h[++idx] = data[i].name;
			h[++idx] = '">';
			h[++idx] = htmlEncode(data[i].name);
			h[++idx] = '</option>';
		}
		$elem.empty().append(h.join(''));
	}

	if(gCacheGroup[sIdent]) {
		populateElement($elem, gCacheGroup[sIdent]);
	} else {
		if (sIdent !== "0") {
			addHourglass();
			$.ajax({
				url: "/surveyKPI/questionListIdent/" + sIdent + "/none/group",
				dataType: 'json',
				cache: false,
				success: function (data) {
					removeHourglass();
					if(handleLogout(data)) {
						var theIdent = sIdent;
						var $theElem = $elem;

						gCacheGroup[theIdent] = data;
						populateElement($theElem, data);
					}

				},
				error: function (xhr, textStatus, err) {
					removeHourglass();
					if(handleLogout(xhr.responseText)) {
						if (xhr.readyState == 0 || xhr.status == 0) {
							return;  // Not an error
						} else {
							alert(localise.set["msg_err_get_q"] + ": " + err);
						}
					}
				}
			});
		} else {
			if (includeNone) {
				$elem.empty().append('option value="0">' + localise.set["c_none"] + '</option>');
			}
		}
	}

}

/*
 * Get the questions suitable for use as a status in a survey group using the survey id as the key
 */
function getGroupStatusQuestions($elem, sId) {

	function populateElement($elem, data) {
		var h = [],
			idx = -1,
			i;

		for (i = 0; i < data.length; i++) {
			h[++idx] = '<option value="';
			h[++idx] = data[i].column_name;
			h[++idx] = '">';
			h[++idx] = htmlEncode(data[i].name);
			h[++idx] = '</option>';
		}
		$elem.empty().append(h.join(''));
	}

	if(gCacheStatusQuestions[sId]) {
		populateElement($elem, gCacheStatusQuestions[sId]);
	} else {
		addHourglass();
		$.ajax({
			url: "/surveyKPI/questionList/" + sId + "/none/group?status=true",
			dataType: 'json',
			cache: false,
			success: function (data) {
				removeHourglass();
				if(handleLogout(data)) {
					var theId = sId;
					var $theElem = $elem;

					gCacheStatusQuestions[theId] = data;
					populateElement($theElem, data);
				}

			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["msg_err_get_q"] + ": " + err);
					}
				}
			}
		});
	}
}

/*
 * Get the questions suitable for use as a status in a survey group using the survey id as the key
 */
function getGroupKeys($key, $key_policy, sId) {

	if(gCacheKeys[sId]) {
		$key.val(gCacheStatusQuestions[sId].key);
		$key_policy.val(gCacheStatusQuestions[sId].key_policy)
	} else {
		addHourglass();
		$.ajax({
			url: "/surveyKPI/cases/keys/" + sId,
			dataType: 'json',
			cache: false,
			success: function (data) {
				removeHourglass();
				if(handleLogout(data)) {
					var theId = sId;

					gCacheStatusQuestions[theId] = data;
					$key.val(gCacheStatusQuestions[sId].key);
					$key_policy.val(gCacheStatusQuestions[sId].key_policy);
				}

			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["c_error"] + ": " + err);
					}
				}
			}
		});
	}
}

function tokenizeAppearance(input) {
	var chunks = [];
	var tokens = [];
	var chunkTokens = [];
	var i;
	var j;
	var chunk;

	// only search/lookup_choices needs special treatment
	var idx1 = input.indexOf('search');
	if(idx1 < 0) {
		idx1 = input.indexOf('lookup_choices');
	}
	if(idx1 >= 0) {
		chunks.push({
			val:input.substring(0, idx1),
			type: "text"
		});
		if(idx1 < input.length) {
			var idx2 = input.lastIndexOf(')');
			if(idx2 >= 0) {
				chunks.push({
					val: input.substring(idx1, idx2 + 1),
					type: "fn"
				});
				if(idx2 < input.length) {
					chunks.push({
						val: input.substring(idx2 + 1),
						type: "text"
					});
				}
			}
		}
	} else {
		chunks.push({
			val: input,
			type: "text"
		});
	}
	for(i = 0; i < chunks.length; i++) {
		chunk = chunks[i].val.trim();
		if(chunk.length > 0) {
			if(chunks[i].type === "text") {
				chunkTokens = chunk.split(/(\s+)/);
			} else {
				chunkTokens = [];
				chunkTokens.push(chunk);
			}
			for(j = 0; j < chunkTokens.length; j++) {
				if(chunkTokens[j].trim().length > 0) {
					tokens.push(chunkTokens[j].trim());
				}
			}
		}
	}
	return tokens;
}

function setOrganisationTheme() {

	if(globals.gSetAsTheme && globals.gOrgId > 0) {

		var mainLogoSrc = getFromLocalStorage("main_logo");
		var logo = "/media/organisation/" + globals.gOrgId + '/settings/mainLogo';
		if(mainLogoSrc !== logo) {
			setInLocalStorage('main_logo', logo);
			$('.main_logo').attr("src", "/media/organisation/" + globals.gOrgId + '/settings/mainLogo');
		}

		// navbar color
		var navbarColor = getFromLocalStorage("navbar_color");
		if(navbarColor !== globals.gNavbarColor) {
			setInLocalStorage('navbar_color', globals.gNavbarColor);
		}
		// navbar text color
		var navbarTextColor = getFromLocalStorage("navbar_text_color");
		if(navbarTextColor !== globals.gNavbarTextColor) {
			setInLocalStorage('navbar_text_color', globals.gNavbarTextColor);
		}
		if(typeof setTheme === "function") { setTheme(); }
	} else {
		// remove styles
		var navbarColorElement = document. getElementById("navbar_color");
		if(navbarColorElement) {
			navbarColorElement.parentNode.removeChild(navbarColorElement);
		}
		setInLocalStorage('navbar_color', undefined);
		setInLocalStorage('navbar_text_color', undefined);
		setInLocalStorage('main_logo', undefined);

		// Set the default logo
		if(typeof setCustomMainLogo === "function") {
			setCustomMainLogo();
		}
	}
}

/*
 * Surround get / set from local storage in case user has disabled local storage reading in browser settings
 */
function getFromLocalStorage(key) {
	var value;
	try {
		value = localStorage.getItem(key);
	} catch (e) {

	}
	return value;
}

function setInLocalStorage(key, value) {
	try {
		if(value === undefined || value === null) {
			localStorage.removeItem(key);
		} else {
			localStorage.setItem(key, value);
		}
	} catch(e) {

	}
}

function populateTaskGroupList() {
	if (typeof globals.gCurrentProject !== "undefined" && globals.gCurrentProject != -1) {
		addHourglass();
		$.ajax({
			url: "/surveyKPI/tasks/taskgroups/" + globals.gCurrentProject,
			cache: false,
			dataType: 'json',
			success: function (taskgroups) {
				removeHourglass();
				if(handleLogout(taskgroups)) {
					var h = [],
						idx = -1,
						i,
						grp,
						firstTg,
						hasCurrentTg = false;

					window.gTaskGroups = taskgroups;   // Keep the task group list

					if (typeof taskgroups != "undefined" && taskgroups.length > 0) {

						for (i = 0; i < taskgroups.length; i++) {
							grp = taskgroups[i];
							h[++idx] = '<option value="';
							h[++idx] = i;
							h[++idx] = '">';
							h[++idx] = htmlEncode(grp.name);
							h[++idx] = '</option>';
						}
					}
					$('.task_group_select').html(h.join(''));
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert("Failed to get task group data");
					}
				}
			}
		});
	}
}

/*
 * Show a loaded file as an image
 * From https://codepen.io/adamrifai/pen/YXdEwz
 */
function displayAsImage(file, img) {

	var imgURL = URL.createObjectURL(file);
	img.onload = function() {
		URL.revokeObjectURL(imgURL);
	};

	img.src = imgURL;
}

/*
 * If debug=yes is passed as a parameter then enable debuging statement
 */
function enableDebugging() {

	if(location.search.indexOf("debug=yes") >= 0) {
		$(document).on('click', function(e) { console.log(e.target) });
	}

}

/*
 * ----------------------------------------------------
 * Common task functions shared between task managmeent page and console
 */
function setupAssignType(user_id, role_id, emails, email_question) {
	$('.assign_group').hide();
	$('.assign_type').removeClass('active');
	if(user_id != 0) {
		$('.user_type_checkbox').addClass('active');
		$('.assign_user').show();
	} else  if(role_id != 0) {
		$('.role_type_checkbox').addClass('active');
		$('.assign_role').show();
	} else if((typeof emails !== "undefined" && emails.trim().length > 0)
			|| (typeof email_question !== "undefined" && email_question.trim().length > 0)) {
		$('.email_type_checkbox').addClass('active');
		$('.assign_email').show();
	} else {        // Default to user
		$('.user_type_checkbox').addClass('active');
		$('.assign_user').show();
	}
}

// Convert a location name into a location index
function getLocationIndex(name, tags) {
	var idx = -1,
		i;

	if(tags) {
		for(i = 0; i < tags.length; i++) {
			if(tags[i].name == name) {
				idx = i;
				break;
			}

		}
	}
	return idx;

}

function saveTask(isConsole, currentTaskFeature, saveType, updateId, callback, tg_id) {
	var url = "/surveyKPI/api/tasks?preserveInitialData=true&tz=UTC",	// Assume we use UTC times in interface
		taskFeature = {
			properties: {}
		},
		fromDate,
		toDate,
		MIN_SHOW_RANGE = 10;

	taskFeature = $.extend(true, {}, currentTaskFeature);
	taskFeature.properties.assignee_ident = undefined;
	taskFeature.properties.assignee_name = undefined;

	/*
	 * Set the properties of the taskFeature from the dialog
	 */
	taskFeature.properties.p_id = globals.gCurrentProject;
	taskFeature.properties.tg_id = tg_id;

	if (!taskFeature.properties.id || taskFeature.properties.id == "") {
		taskFeature.properties["id"] = 0;
	}
	taskFeature.properties.name = $('#tp_name').val();		// task name
	var surveyIdentifier = $('#tp_form_name').val();
	if(!surveyIdentifier) {
		alert(localise.set["msg_pss"]);
		return false;
	}
	if(isConsole) {
		taskFeature.properties.survey_ident = surveyIdentifier;	// Survey Ident
		taskFeature.properties.form_id = undefined;
	} else {
		// old fashioned
		taskFeature.properties.form_id = surveyIdentifier;	// form id
		taskFeature.properties.survey_ident = undefined;
	}

	taskFeature.properties.assign_type = $("button.assign_type.active", "#task_properties").attr("id");
	if(taskFeature.properties.assign_type == 'tp_user_type') {
		taskFeature.properties.assignee = $('#tp_user').val();
		taskFeature.properties.emails = undefined;
	} else if(taskFeature.properties.assign_type == 'tp_email_type') {
		taskFeature.properties.assignee = 0;
		taskFeature.properties.emails = $('#tp_assign_emails').val();
		if(!validateEmails(taskFeature.properties.emails)) {
			alert(localise.set["msg_inv_email"]);
			return false;
		}
	}

	if(isConsole) {
		taskFeature.properties.update_id = updateId;
		taskFeature.properties.initial_data_source = 'survey';
	}

	taskFeature.properties.repeat = $('#tp_repeat').prop('checked');
	taskFeature.properties.complete_all = $('#tp_pol').prop('checked');
	taskFeature.properties.assign_auto = $('#tp_assign_auto').prop('checked');

	fromDate = $('#tp_from').data("DateTimePicker").date();
	toDate = $('#tp_to').data("DateTimePicker").date();

	// Validate dates
	if(toDate && !fromDate) {       // Can't have a to date without a from date
		alert(localise.set["msg_no_from"]);
		return false;
	}
	if(toDate && fromDate && fromDate > toDate) {       // To date must be after from date
		alert(localise.set["msg_sel_dates"]);
		return false;
	}

	if (fromDate) {
		taskFeature.properties.from = utcTime(fromDate.format("YYYY-MM-DD HH:mm:ss"));
	}
	if (toDate) {
		taskFeature.properties.to = utcTime(toDate.format("YYYY-MM-DD HH:mm:ss"));
	}

	taskFeature.properties.location_trigger = $('#nfc_uid').val();
	taskFeature.properties.guidance = $('#tp_guidance').val();
	taskFeature.properties.show_dist = $('#tp_show_dist').val();

	/*
	 * Save location group and location name
	 */
	var locationIdx = $('#location_select').val();
	if(saveType == "nl") {
		taskFeature.properties.location_group = $('#locationGroupSave').val();
		taskFeature.properties.location_name = $('#locationSave').val();
	} else if(saveType == "ul" && locationIdx != "-1") {
		taskFeature.properties.location_group = $('.location_group_list_sel').text();
		taskFeature.properties.location_name = window.gTags[locationIdx].name;
	} else {
		taskFeature.properties.location_group = undefined;
		taskFeature.properties.location_name = undefined;
	}
	taskFeature.properties.save_type = saveType;

	/*
	 * Convert the geoJson geometry into longitude and latitude for update
	 */
	if (currentTaskFeature.geometry) {
		if (currentTaskFeature.geometry.coordinates && currentTaskFeature.geometry.coordinates.length > 1) {
			//taskFeature.properties.location = "POINT(" + globals.gCurrentTaskFeature.geometry.coordinates.join(" ") + ")";  // deprecate
			taskFeature.properties.lon = currentTaskFeature.geometry.coordinates[0];
			taskFeature.properties.lat = currentTaskFeature.geometry.coordinates[1];

		} else {
			//taskFeature.properties.location = "POINT(0 0)"; // deprecate
			taskFeature.properties.lon = 0;
			taskFeature.properties.lat = 0;
		}
	}

	// TODO task update details (updating existing record)

	// Validations
	if(typeof taskFeature.properties.show_dist === "undefined") {
		taskFeature.properties.show_dist = 0;
	} else {
		taskFeature.properties.show_dist = +taskFeature.properties.show_dist;
	}
	if (taskFeature.properties.show_dist && taskFeature.properties.show_dist < MIN_SHOW_RANGE) {
		alert(localise.set["msg_val_show_dist"]);
		$('#tp_show_dist').focus();
		return;
	}


	var tpString = JSON.stringify(taskFeature.properties);

	addHourglass();
	$.ajax({
		type: "POST",
		dataType: 'text',
		cache: false,
		contentType: "application/x-www-form-urlencoded",
		url: url,
		data: {task: tpString},
		success: function (data, status) {
			removeHourglass();
			if(handleLogout(data)) {
				window.bsModalHide('#task_properties');
				callback();
			}
		},
		error: function (xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				alert(localise.set["msg_err_upd"] + " " + xhr.responseText);	// Alerts htmlencode text already
			}
		}
	});
}

/*
 * Get the list of users from the server so they can be assigned to tasks
 */
function getTaskUsers(projectId) {
	var $users = $('.users_select,#users_filter'),
		i, user,
		h = [],
		idx = -1;

	$users.empty();
	$('#users_filter').append('<option value="0">' + localise.set["t_au"] + '</options>');

	$('#users_select_new_task, #users_task_group, #users_select_user, #tp_user')
		.append('<option value="-1">' + localise.set["t_u"] + '</options>');

	$('#users_task_group').append('<option value="-2">' + localise.set["t_ad"] + '</options>');
	$.ajax({
		url: "/surveyKPI/userList",
		cache: false,
		success: function (data) {

			if(handleLogout(data)) {
				for (i = 0; i < data.length; i++) {
					user = data[i];
					// Check that this user has access to the project

					if (!projectId || userHasAccessToProject(user, projectId)) {
						h[++idx] = '<option value="';
						h[++idx] = user.id;
						h[++idx] = '">';
						h[++idx] = htmlEncode(user.name);
						h[++idx] = '</option>';
					}
				}
				$users.append(h.join(''));
			}
		},
		error: function (xhr, textStatus, err) {
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + err);
				}
			}
		}
	});
}

function userHasAccessToProject(user, projectId) {
	var i;
	if(user.projects) {
		for (i = 0; i < user.projects.length; i++) {
			if (user.projects[i].id == projectId) {
				return true;
			}
		}
	}
	return false;
}

function setupTaskDialog() {
	$('#tp_email_type, #assign_email_type').click(function() {
		$('.assign_type').removeClass('active');
		$(this).addClass('active');

		$('.assign_user, .assign_role,.assign_data').hide();
		$('.assign_email').show();
		$('#assign_data').prop('placeholder', localise.set['n_eqc']);
		$('.assign_data').show();
	});
	$('#tp_user_type, #assign_user_type').click(function() {
		$('.assign_type').removeClass('active');
		$(this).addClass('active');

		$('.assign_user').show();
		$('.assign_role,.assign_email').hide();
		if($('#users_task_group').val() == -2) {
			$('#assign_data').prop('placeholder', "");
			$('.assign_data').show();
		} else {
			$('.assign_data').hide();
		}
	});
	$('#tp_role_type, #assign_role_type').click(function() {
		$('.assign_type').removeClass('active');
		$(this).addClass('active');

		$('.assign_user, .assign_email').hide();
		$('.assign_role').show();
		if($('#roles_task_group').val() == -2) {
			$('#assign_data').prop('placeholder', "");
			$('.assign_data').show();
		} else {
			$('.assign_data').hide();
		}
	});

	$('#tp_from').datetimepicker({
		useCurrent: false,
		locale: gUserLocale || 'en'
	});

	$('#tp_to').datetimepicker({
		useCurrent: false,
		locale: gUserLocale || 'en'
	});

	$('#tp_from').on("dp.change", function () {

		var startDateLocal = $(this).data("DateTimePicker").date(),
			endDateLocal = $('#tp_to').data("DateTimePicker").date(),
		originalStart = globals.gCurrentTaskFeature.properties.from,
		originalEnd = globals.gCurrentTaskFeature.properties.to,
			newEndDate,
			duration;

		if (startDateLocal) {

			if (originalEnd && originalStart) {
				duration = moment(originalEnd, "YYYY-MM-DD HH:mm:ss").diff(moment(originalStart, "YYYY-MM-DD HH:mm:ss"), 'hours');
				newEndDate = startDateLocal.add(duration, 'hours');
				$('#tp_to').data("DateTimePicker").date(newEndDate);
			}
		}



	});

}

function getStatusClass(status, assign_auto) {

	var statusClass = "";

	if (status === "new") {
		if(assign_auto) {
			statusClass = "bg-orange";
		} else {
			statusClass = "bg-info";
		}
	} else if (status === "submitted" || status === "success") {
		statusClass = "bg-success";
	} else if (status === "late") {
		statusClass = "bg-danger";
	} else if (status === "accepted" || status === "pending" || status === "unresolved" || status === "no_recipients") {
		statusClass = "bg-warning";
	} else 	if (status === "error" || status === "unsent" || status === "unsubscribed"
		|| status === "blocked" || status === "rejected" || status === "cancelled" || status === "deleted") {
		statusClass = "bg-rejected";
	} else {
		statusClass = "bg-success";
	}
	return statusClass;
}

/*
 *------------------------------------------------------------------
 * Common notification functions shared between console and notifications
 */
function edit_notification(edit, idx, inconsole) {

	var notification;
	var title;

	document.getElementById("notification_edit_form").reset();

	if(edit) {
		notification = window.gNotifications[idx];

		$('#bundle').prop('checked', notification.bundle);
		$('#addNotificationLabel').text(localise.set["msg_edit_notification"]);
		$('#trigger').val(notification.trigger);
		$('#target').val(notification.target);
		$('#name').val(notification.name);
		setTargetDependencies(notification.target);
		$('.assign_question').hide();
		if(notification.target === 'escalate' && notification.remote_user === '_data') {
			$('.assign_question').removeClass('d-none').show();
		}

		gSelectedOversightQuestion = notification.updateQuestion;
		gSelectedOversightSurvey = notification.updateSurvey;
		setTriggerDependencies(notification.trigger);
		setAttachDependencies(notification.notifyDetails.attach);

		if (notification.trigger !== "task_reminder") {
			if(notification.bundle) {
				$('#bundle_survey').val(notification.bundle_ident).change();
			} else {
				$('#survey').val(notification.s_id).change();
			}
		}
		$('#not_filter').val(notification.filter);
		$('#update_value').val(notification.updateValue);
		$('#alerts').val(notification.alert_id);
		$('#sc_question').val(notification.updateQuestion);
		$('#sc_value').val(notification.updateValue);

		// reminder settings
		if (!inconsole) {
			$('#task_group').val(getTaskGroupIndex(notification.tgId));
			if ((notification.period)) {
				var periodArray = notification.period.split(" ");
				if (periodArray.length > 1) {
					$('#r_period').val(periodArray[0]);
					$('#period_list_sel').val(periodArray[1]);
				}
			}
			if(notification.trigger === "task_reminder") {
				taskGroupChanged($('#task_group').val(), notification.notifyDetails.emailQuestionName, notification.notifyDetails.emailMeta);
			}
		}

		// Periodic settings
		$('#periodic_period').val(notification.periodic_period);
		$('#periodic_time').val(notification.periodic_time);
		$('#periodic_week_day').val(notification.periodic_week_day);
		$('#periodic_month_day').val(notification.periodic_month_day);
		$('#periodic_month, #periodic_month_quarter').val(notification.periodic_month);
		$('#report').val(notification.r_id);
		if(notification.notifyDetails && notification.notifyDetails.report_type === 'ops_summary') {
			$('#report').val('ops_summary');
		}
		setPeriodDependencies(notification.periodic_period);

		if(notification.trigger !== "task_reminder" && (typeof notification.alert_id !== 'undefined'
			|| (notification.notify_details && (notification.notifyDetails.emailQuestionName || notification.notifyDetails.emailMeta)))) {

				surveyChangedNotification(notification.notifyDetails.emailQuestionName,
					notification.notifyDetails.assign_question,
					notification.notifyDetails.emailMeta,
					notification.alert_id,
					notification.updateQuestion,
					notification.notifyDetails.survey_case);
		}

		if (notification.notifyDetails) {

			if (notification.target == "email" || notification.target == "escalate") {
				if (notification.notifyDetails.emails) {
					$('#notify_emails').val(notification.notifyDetails.emails.join(","));
				}
				$('#assigned_user').prop('checked', notification.notifyDetails.emailAssigned);
				$('#email_subject').val(notification.notifyDetails.subject);
				$('#email_content').val(notification.notifyDetails.content);
				$('#email_attach').val(notification.notifyDetails.attach);
				$('#include_references').prop('checked', notification.notifyDetails.include_references);
				$('#launched_only').prop('checked', notification.notifyDetails.launched_only);
			} else if (notification.target == "sms") {
				if (notification.notifyDetails.emails) {
					$('#notify_sms').val(notification.notifyDetails.emails.join(","));
				}
				$('#sms_content').val(notification.notifyDetails.content);
				$('#sms_attach').val(notification.notifyDetails.attach);
				$('#sms_sender_id').val(notification.notifyDetails.subject);
			} else if (notification.target == "conversation") {
				if (notification.notifyDetails.emails) {
					$('#notify_sms').val(notification.notifyDetails.emails.join(","));
				}
				$('#conversation_text').val(notification.notifyDetails.content);
			} else if (notification.target == "webhook") {
				$('#callback_url').val(notification.notifyDetails.callback_url);
			} else if (notification.target == "sharepoint_list") {
				var nd = notification.notifyDetails;
				$('input[name="sp_operation"][value="' + (nd.sp_operation || 'insert') + '"]').prop('checked', true);
				spOperationChanged(nd.sp_operation);
				loadSpListNames(nd.sp_list_title, function() {
					if(nd.sp_list_title) {
						loadSpColumns(nd.sp_list_title, function() {
							spPopulateMatchSelects(nd.sp_match_column, nd.sp_match_field);
							$('#sp_column_map_body').empty();
							if(nd.sp_column_map) {
								nd.sp_column_map.forEach(function(row) {
									spAddColumnMapRow(row.sp_column, row.smap_field);
								});
							}
						});
					}
				});
			}
		}
		if (!inconsole) {
			$('#fwd_user').val(notification.remote_user);
			$('#assign_question').val(notification.notifyDetails.assign_question);
			$('#survey_case').val(notification.notifyDetails.survey_case);
			gEligibleUser = notification.remote_user;
			// Password not returned from server - leave blank

			$('#fwd_host').val(notification.remote_host);

			if (notification.target === 'escalate' || notification.target === 'reference') {
				// Restore escalate/reference assign type (user vs role) - shared controls
				restoreEscalateAssignType(notification.remote_user);

				// For user-type assignment, set the select value and show assign_question if _data
				if(!notification.remote_user || notification.remote_user.indexOf('_role:') !== 0) {
					$('#user_to_assign').val(notification.remote_user).change();
					if($('#user_to_assign').val() === '_data') {
						$('.assign_question').removeClass('d-none').show();
					}
				}
			}

			if (notification.enabled) {
				$('#nt_enabled').prop('checked', true);
			} else {
				$('#nt_enabled').prop('checked', false);
			}
		}

		window.gUpdateFwdPassword = false;
		window.gSelectedNotification = notification.id;
	} else {

		$('#fwd_host').val(window.gRemote_host);	// Set the values to the one's last used
		$('#fwd_user').val(window.gRemote_user);

		$('#survey').change();

		setTargetDependencies('email');
		setTriggerDependencies('submission');
		restoreEscalateAssignType(undefined);		// New notification defaults to assigning a user

		// Reminders
		$('#r_period').val(1);
		$('#period_list_sel').val('days');
		$('#nt_enabled').prop('checked',true);
		window.gUpdateFwdPassword = true;
		window.gSelectedNotification = -1;
	}
	bundleSelectChanged();

}

function bundleSelectChanged() {
	if($('#bundle').is(':checked')) {
		$('.bundle').show();
		$('.notbundle').hide();
	} else {
		$('.bundle').hide();
		$('.notbundle').show();
	}
}
// Loaded SharePoint columns for the currently configured list
var gSpColumns = [];

function setTargetDependencies(target) {
	$('.sms_options, .webhook_options, .email_options, .escalate_options, .reference_options, .conv_options, .sharepoint_options, .dhis2_options').hide();
	if(target === "email") {
		$('.email_options').show();
		initMsgNotPopup(target);
	} else if(target === "sms") {
		$('.sms_options').show();
	} else if(target  === "webhook") {
		$('.webhook_options').show();
	} else if(target  === "escalate") {
		$('.escalate_options,.email_options').show();
		applyEscalateAssignType();		// Both assign rows share the class - only one should be shown
	} else if(target  === "reference") {
		$('.reference_options').show();		// References give read only access to many users - no email
		applyEscalateAssignType();
	} else if(target  === "conversation") {
		$('.conv_options').show();
		initMsgNotPopup(target);
	} else if(target === "sharepoint_list") {
		$('.sharepoint_options').show();
		loadSpListNames();
	} else if(target === "dhis2") {
		/*
		 * Nothing to configure here.  What is sent is decided by the export mapping on the
		 * bundle, so this only explains where that lives
		 */
		$('.dhis2_options').show();
	}
	applyPeriodicRestrictions();
}

/*
 * A periodic notification sends a report, it is not about a record.  So it can only be an email
 * and there is no assigned user to send it to
 */
function applyPeriodicRestrictions() {
	var periodic = $('#trigger').val() === 'periodic';
	$('#target option').each(function() {
		if($(this).val() !== 'email') {
			$(this).prop('disabled', periodic).prop('hidden', periodic);
		}
	});
	if(periodic) {
		$('#assigned_user').prop('checked', false);
		$('#assigned_user_row').hide();
		if($('#target').val() !== 'email') {
			$('#target').val('email');
			setTargetDependencies('email');
		}
	} else {
		var target = $('#target').val();
		$('#assigned_user_row').toggle(target === 'email' || target === 'escalate');
	}
}

function setTriggerDependencies(trigger) {
	$('.task_reminder_options,.update_options, .submission_options, .cm_alert_options, .periodic_options, .sc_options').hide();
	if(trigger === "submission" || trigger === "conflict" || trigger === "case_reopened") {
		$('.submission_options').show();
	} else if(trigger === "task_reminder") {
		$('.task_reminder_options').show();
		$('#target').val('email');
		setTargetDependencies('email');
	} else if(trigger === "cm_alert") {
		$('.cm_alert_options').show();
	} else if(trigger === "periodic") {
		$('.periodic_options').show();
	} else if(trigger === "server_calc") {
		$('.sc_options').show();
	}
	applyPeriodicRestrictions();
}

function setAttachDependencies(attach) {
	if(attach === "pdf" || attach === "pdf_landscape") {
		$('.pdf_options').show();
	} else  {
		$('.pdf_options').hide();
	}
}

function setPeriodDependencies(period) {
	$('.periodic_week_day, .periodic_month_day, .periodic_month, .periodic_month_quarter').hide();
	if(period === "weekly") {
		$('.periodic_week_day').show();
	} else if(period === "monthly") {
		$('.periodic_month_day').show();
	} else if(period === "yearly") {
		$('.periodic_month').show();
	} else if(period === "quarterly") {
		$('.periodic_month_quarter').show();
	}
}

/*
 * Initialise notification popup
 * Only required if the eDitRecord variable is set as used in immediate notifications
 */
function initMsgNotPopup(target) {
	if(window.gEditRecord) {
		var $email = $('#email_cur');
		var other = localise.set["c_other"];

		$('.recvd_emails').hide();

		$email.empty();
		var hasEmailSelect = false;
		if (window.gEditRecord.contacts) {
			for (const [key, value] of Object.entries(window.gEditRecord.contacts)) {
				if (value.channel === 'email' || (!value.channel && key.indexOf("@") > 0)) {
					hasEmailSelect = true;
					$email.append(`<option value="${key}">${key}</option>`);
				}
			}
		}
		$email.append(`<option value="other">${other}</option>`);

		if(hasEmailSelect) {
			$('.recvd_emails').show();
		}

		if(target === "conversation") {
			getCaseConversation();
		}
	}
}

/*
 * Get the conversation that established the case
 * Messages can only be sent to this conversation
 */
var gCaseConversation;
function getCaseConversation() {

	gCaseConversation = undefined;
	$('#msg_their_nbr').val('');
	$('.no_conv').hide();

	var sIdent = $('#not_form_name').val();
	var record = window.gTasks && window.gTasks.gSelectedRecord;
	if(!sIdent || !record || !record.instanceid) {
		$('.no_conv').show();
		return;
	}

	var url = "/surveyKPI/notifications/conversation/" + encodeURIComponent(sIdent) + "/" + encodeURIComponent(record.instanceid);
	addHourglass();
	$.ajax({
		url: url,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				if(data && data.theirNumber) {
					gCaseConversation = data;
					$('#msg_their_nbr').val(data.theirNumber + ' - ' + data.channel);
				} else {
					$('.no_conv').show();
				}
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					$('.no_conv').show();
					console.log("Error: Failed to get the case conversation: " + err);
				}
			}
		}
	});
}

/*
 * Update the notification list
 */
function updateNotificationTypes(data) {

	var $selector=$('#target'),
		i,
		h = [],
		idx = -1;

	for(i = 0; i < data.length; i++) {

		h[++idx] = '<option value="';
		h[++idx] = data[i];
		h[++idx] = '">';
		h[++idx] = localise.set["c_" + data[i]];
		h[++idx] = '</option>';
	}

	$selector.empty().append(h.join(''));
	gConversationalSMS = false;
	applyPeriodicRestrictions();

}

/*
 * Load the existing notifications from the server
 */
function getNotificationTypes(page) {

	addHourglass();
	$.ajax({
		url: '/surveyKPI/notifications/types?page=' + page,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				window.gNotificationTypes = data;
				if (data) {
					updateNotificationTypes(data);
					if(gTasks && gTasks.cache && gTasks.cache.currentData) {
						updateConversationalSMS(gTasks.cache.currentData.sms);
					}
				}
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					console.log("Error: Failed to get list of notification types: " + err);
				}
			}
		}
	});
}

/*
 * Update anything related to using conversations and SMS
 */
function updateConversationalSMS(sms) {
	if(sms && !gConversationalSMS) {  // Add if there is SMS data associated with this survey and the type has not already been added
		var $selector=$('#target'),
			h = [],
			idx = -1;


		h[++idx] = '<option value="conversation">';
		h[++idx] = localise.set["c_conversation"];
		h[++idx] = '</option>';

		$selector.append(h.join(''));
		gConversationalSMS = true;
	}
}

function setupNotificationDialog() {

	// Set change function trigger
	$('#trigger').off().change(function() {
		var trigger = $(this).val();
		setTriggerDependencies(trigger);
		if(trigger === "task_reminder") {
			taskGroupChanged($('#task_group').val());
		}
		if(trigger === "console_update") {
			getGroupSurveys($('#survey').val(), showOversightSurveys);
		}
	});
	setTriggerDependencies("submission");

	// Set change function target
	$('#target').off().change(function() {
		setTargetDependencies($(this).val());
	});
	setTargetDependencies("email");

	// Escalate assign-type toggle (User vs Role — no email, cases are single-assignee)
	$('#esc_assign_user_type').off().click(function() {
		$('#esc_assign_user_type').addClass('active');
		$('#esc_assign_role_type').removeClass('active');
		applyEscalateAssignType();
	});
	$('#esc_assign_role_type').off().click(function() {
		$('#esc_assign_role_type').addClass('active');
		$('#esc_assign_user_type').removeClass('active');
		applyEscalateAssignType();
		loadRolesForEscalate();
	});

	// Set change function attach
	$('#email_attach').off().change(function() {
		setAttachDependencies($(this).val());
	});

	// Set dependencies on a periodic trigger period change
	setPeriodDependencies($('#period_period').val());
	$('#periodic_period').off().change(function() {
		setPeriodDependencies($(this).val());
	});


	// Set focus on notification name when edit notification is opened
	$('#addNotificationPopup').on('shown.bs.modal', function () {
		$('#name').focus();
	});

	setupSharePointNotification();

	/*
	 * Functions for forwarding
	 */
	$('#fwd_host').change(function(){
		var host = $(this).val();
		if(host.length === 0) {
			return false;
		} else if(host.substr(0, 4) !== "http") {
			alert(localise.set["msg_val_prot"]);
			return false;
		}
	});

	$('#fwd_password').change(function(){
		window.gUpdateFwdPassword = true;
	});

}

/*
 Get updated question names if the task group changes
 */
function taskGroupChanged(tgIndex, emailQuestionName, emailMetaName) {

	var tg = gTaskGroups[tgIndex];
	var language = "none";
	var qList;
	var metaList;

	if(tg && tg.source_s_id) {
		qList = globals.gSelector.getSurveyQuestions(tg.source_s_id, language);
		metaList = globals.gSelector.getSurveyMeta(tg.source_s_id);
	} else {
		qList = [];
		metaList = [];
	}

	if(!qList) {
		getQuestionList(tg.source_s_id, language, 0, "-1", undefined, false,
			undefined, undefined, emailQuestionName, undefined);
	} else {
		setSurveyViewQuestions(qList, undefined, undefined, undefined, emailQuestionName, undefined, undefined, undefined);
	}

	if(!metaList) {
		getMetaList(tg.source_s_id, undefined);
	} else {
		setSurveyViewMeta(metaList, undefined);
	}
}

/*
 * Process a save notification when the target is "email"
 */
function saveEmail() {

	var notification = {};
	var emails = $('#notify_emails').val();
	var emailQuestionName = $('#email_question').val();
	var emailMetaItem = $('#email_meta').val();
	var emailAssigned = $('#assigned_user').is(':checked');
	var emailArray;
	var i;

	// validate
	// Must specifify an email
	notification.error = false;
	if((!emails || emails.trim().length == 0) && (!emailQuestionName || emailQuestionName == "-1")
		&& (!emailMetaItem || emailMetaItem == "-1") && !emailAssigned) {
		notification.error = true;
		notification.errorMsg = localise.set["msg_inv_email"];
		notification.notifyDetails = {};
	}

	// Text email must be valid email addresses
	if(emails && emails.trim().length > 0) {
		emailArray = emails.split(",");
		for (i = 0; i < emailArray.length; i++) {
			if (!validateEmails(emailArray[i])) {
				notification.error = true;
				notification.errorMsg = localise.set["msg_inv_email"];
				notification.notifyDetails = {};
				break;
			}
		}
	}

	if(!notification.error) {
		notification.target = "email";
		notification.notifyDetails = {};
		notification.notifyDetails.emails = emailArray;
		notification.notifyDetails.emailQuestionName = emailQuestionName;
		notification.notifyDetails.emailAssigned = emailAssigned;
		notification.notifyDetails.emailMeta = emailMetaItem;
		notification.notifyDetails.subject = $('#email_subject').val();
		notification.notifyDetails.content = $('#email_content').val();
		notification.notifyDetails.attach = $('#email_attach').val();
		notification.notifyDetails.include_references = $('#include_references').prop('checked');
		notification.notifyDetails.launched_only = $('#launched_only').prop('checked');
	}

	return notification;
}

/*
 * Process a save notification when the target is "sms"
 */
function saveSMS() {

	var notification = {};

	notification.target = "sms";
	notification.notifyDetails = {};
	notification.notifyDetails.emails = $('#notify_sms').val().split(",");
	notification.notifyDetails.emailQuestionName = $('#sms_question').val();
	notification.notifyDetails.subject = $('#sms_sender_id').val();
	notification.notifyDetails.content = $('#sms_content').val();
	notification.notifyDetails.attach = $('#sms_attach').val();

	return notification;
}

/*
 * Process a save notification when the target is "document"
 */
function saveDocument() {

	var notification = {};

	notification.target = "document";
	notification.notifyDetails = {};

	return notification;
}

/*
 * Process a save notification when the target is "conversation"
 */
function saveConversation() {

	var notification = {};

	notification.target = "conversation";
	notification.notifyDetails = {};
	notification.notifyDetails.content = $('#conversation_text').val();

	// The server sends to the case's conversation, these are only a record of what the user saw
	if(gCaseConversation) {
		notification.notifyDetails.emails = [gCaseConversation.theirNumber];		// Must be sent as an array
		notification.notifyDetails.ourNumber = gCaseConversation.ourNumber;
		notification.notifyDetails.msgChannel = gCaseConversation.channel;
	} else {
		notification.error = true;
		notification.errorMsg = localise.set["msg_no_conv"];
	}
	return notification;
}

/*
 * Process a save notification when the target is "webhook"
 */
/*
 * A DHIS2 notification carries no settings of its own.  It says only that when a record
 * changes, the totals for its period should be recalculated and sent, and what to send is
 * held in the export mapping on the bundle
 */
function saveDhis2() {

	var notification = {};

	notification.target = "dhis2";
	notification.notifyDetails = {};

	return notification;
}

function saveWebhook() {

	var error = false,
		callback_url,
		notification = {};

	callback_url = $('#callback_url').val();

	if(!error) {

		notification.target = "webhook";
		notification.remote_user = $('#fwd_user').val();
		notification.remote_password = $('#fwd_password').val();
		notification.notifyDetails = {};
		notification.notifyDetails.callback_url = callback_url;
		notification.update_password = window.gUpdateFwdPassword;

	} else {
		notification.error = true;
	}

	return notification;
}

/*
 * An escalation that assigns a role only assigns everyone in it when the case's bundle allows multiple
 * assignees.  Tell the person who set it up if it does not.  survey is a survey id or a bundle ident.
 */
function warnRoleNeedsMultipleAssignees(survey) {
	if(!survey) {
		return;
	}
	$.ajax({
		url: "/surveyKPI/cases/multiple/" + encodeURIComponent(survey),
		dataType: 'json',
		cache: false,
		success: function(data) {
			if(data && data.multipleAssignees === false) {
				alert(localise.set["mf_role_single"]);
			}
		}
	});
}

/*
 * Process a save notification when the target is "escalate"
 */
function saveEscalate() {

	var error = false,
		notification = {};

	if(!error) {

		notification.target = "escalate";
		if($('#esc_assign_role_type').hasClass('active')) {
			var roleId = $('#role_to_assign_notif').val();
			notification.remote_user = '_role:' + roleId;
		} else {
			notification.remote_user = $('#user_to_assign').val();
		}

		notification.notifyDetails = {};
		notification.notifyDetails.survey_case = $('#survey_case').val();
		notification.notifyDetails.assign_question = $('#assign_question').val();

	} else {
		notification.error = true;
	}

	return notification;
}

/*
 * Save a reference notification. Like escalate it assigns by user or role and reuses the
 * same controls, but it gives read only access to many users (all members of the role) and
 * sends no email.
 */
function saveReference() {

	var notification = {};

	notification.target = "reference";
	if($('#esc_assign_role_type').hasClass('active')) {
		var roleId = $('#role_to_assign_notif').val();
		notification.remote_user = '_role:' + roleId;
	} else {
		notification.remote_user = $('#user_to_assign').val();
	}

	notification.notifyDetails = {};
	notification.notifyDetails.survey_case = $('#survey_case').val();
	notification.notifyDetails.assign_question = $('#assign_question').val();

	return notification;
}

/*
 * SharePoint list notification helpers
 */

// Fetch columns for a SP list, store in gSpColumns, repopulate all column selects, call callback when done
function loadSpColumns(listTitle, callback) {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/server/sharepoint/lists/" + encodeURIComponent(listTitle) + "/fields",
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			gSpColumns = data || [];
			spRefreshColumnSelects();
			if(typeof callback === 'function') callback();
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			alert(localise.set["c_error"] + ": " + err);
		}
	});
}

// Rebuild every .sp_col_select dropdown from gSpColumns
function spRefreshColumnSelects() {
	$('.sp_col_select').each(function() {
		var current = $(this).val();
		$(this).empty();
		gSpColumns.forEach(function(f) {
			$('<option>').val(f.internalName).text(f.displayName).appendTo($('.sp_col_select'));
		});
		if(current) $(this).val(current);
	});
}

// Populate the survey field selects from the cached question list
function spRefreshFieldSelects() {
	var sId = $('#survey').val() || 0;
	var language = "none";
	var qList = globals.gSelector.getSurveyQuestions(sId, language) || [];
	$('.sp_field_select').each(function() {
		var current = $(this).val();
		$(this).empty();
		$('<option>').val('').text('').appendTo($(this));
		qList.forEach(function(q) {
			$('<option>').val(q.name).text(q.name).appendTo($(this));
		}.bind(this));
		if(current) $(this).val(current);
	});
}

// Show/hide the update-specific match fields

// Set match selects to saved values after columns are loaded
function spPopulateMatchSelects(matchCol, matchField) {
	if(matchCol) $('#sp_match_column').val(matchCol);
	if(matchField) $('#sp_match_field').val(matchField);
}

// Add one row to the column map table
function spAddColumnMapRow(spValue, smapValue) {
	var $spSelect = $('<select class="form-select form-select-sm sp_col_select">');
	var $smapSelect = $('<select class="form-select form-select-sm sp_field_select">');

	// Populate SP columns
	gSpColumns.forEach(function(f) {
		$('<option>').val(f.internalName).text(f.displayName).appendTo($spSelect);
	});

	// Populate survey fields
	var sId = $('#survey').val() || 0;
	var qList = globals.gSelector.getSurveyQuestions(sId, "none") || [];
	$('<option>').val('').text('').appendTo($smapSelect);
	qList.forEach(function(q) {
		$('<option>').val(q.name).text(q.name).appendTo($smapSelect);
	});

	if(spValue)   $spSelect.val(spValue);
	if(smapValue) $smapSelect.val(smapValue);

	var $deleteBtn = $('<button type="button" class="btn btn-sm btn-danger">×</button>').click(function() {
		$(this).closest('tr').remove();
	});

	$('<tr>')
		.append($('<td>').append($spSelect))
		.append($('<td>').append($smapSelect))
		.append($('<td>').append($deleteBtn))
		.appendTo($('#sp_column_map_body'));
}

/*
 * Populate #sp_list_name select directly from SharePoint.
 * Optionally pre-selects selectedTitle and calls callback after load.
 */
function loadSpListNames(selectedTitle, callback) {
	$.ajax({
		url: '/surveyKPI/sharepoint/lists',
		type: 'GET',
		success: function(data) {
			var $sel = $('#sp_list_name').empty();
			$sel.append($('<option>').val('').text('-- select --'));
			(data || []).forEach(function(title) {
				$sel.append($('<option>').val(title).text(title));
			});
			if(selectedTitle) $sel.val(selectedTitle);
			if(callback) callback();
		}
	});
}

/*
 * Wire up SharePoint notification dialog events.
 * Called once from setupNotificationDialog().
 */
function setupSharePointNotification() {
	$('#sp_list_name').off('change').change(function() {
		var listTitle = $(this).val();
		if(listTitle) loadSpColumns(listTitle);
	});

	$('input[name="sp_operation"]').off().change(function() {
		spOperationChanged($(this).val());
	});

	$('#spAddRow').off().click(function() {
		spAddColumnMapRow('', '');
	});
}

function spOperationChanged(operation) {
	if(operation === 'update') {
		$('.sp_update_options').show();
		spRefreshFieldSelects();
	} else {
		$('.sp_update_options').hide();
	}
}

/*
 * Collect SharePoint list notification data from the dialog
 */
function saveSharePointList() {
	var notification = {};

	var listTitle = ($('#sp_list_name').val() || '').trim();
	if(!listTitle) {
		notification.error = true;
		notification.errorMsg = localise.set["msg_sel_sp_list"];
		return notification;
	}

	var operation = $('input[name="sp_operation"]:checked').val() || 'insert';
	var columnMap = [];
	$('#sp_column_map_body tr').each(function() {
		var spCol  = $(this).find('.sp_col_select').val();
		var smapField = $(this).find('.sp_field_select').val();
		if(spCol && smapField) {
			columnMap.push({ sp_column: spCol, smap_field: smapField });
		}
	});

	notification.target = "sharepoint_list";
	notification.notifyDetails = {
		sp_list_title: listTitle,
		sp_operation: operation,
		sp_column_map: columnMap
	};

	if(operation === 'update') {
		notification.notifyDetails.sp_match_column = $('#sp_match_column').val();
		notification.notifyDetails.sp_match_field  = $('#sp_match_field').val();
	}

	return notification;
}

function getTaskGroupIndex(tgId) {
	var i;
	if(gTaskGroups && gTaskGroups.length > 0 && tgId) {
		for(i = 0; i < gTaskGroups.length; i++) {
			if(gTaskGroups[i].tg_id == tgId) {
				return i;
			}
		}
	}
	return 0;
}

function surveyChangedNotification(qName, assignQuestion, metaItem, alertId, updateQuestion, surveyVal) {

	var language = "none",
		bundle = $('#bundle').is(':checked'),
		sId = $('#survey').val() || 0,
		bundle_ident = $('#bundle_survey').val(),
		qList,
		metaList,
		alertList;

	if(bundle && bundle_ident) {
		getGroupSurveys(bundle_ident, setGroupSelector, surveyVal);		// Get the surveys in the group
	} else if(sId) {
		if(!qName) {
			qName = "-1";
		}

		getGroupSurveys(sId, setGroupSelector, surveyVal);		// Get the surveys in the group

		qList = globals.gSelector.getSurveyQuestions(sId, language);
		metaList = globals.gSelector.getSurveyMeta(sId);
		alertList = globals.gSelector.getSurveyAlerts(sId);

		if(!qList) {
			getQuestionList(sId, language, 0, "-1", undefined, false,
				undefined, undefined, qName, assignQuestion, updateQuestion);
		} else {
			setSurveyViewQuestions(qList, undefined, undefined, undefined, qName, assignQuestion, undefined, updateQuestion);
		}

		if(!metaList) {
			getMetaList(sId, metaItem);
		} else {
			setSurveyViewMeta(metaList, metaItem);
		}

		if(!alertList) {
			getAlertList(sId, alertId);
		} else {
			setSurveyAlerts(alertList, alertId);
		}

	}
}

function getInitialDataLink(task) {
	var tab = [],
		idx = -1;

	tab[++idx] = '<a href="';
	tab[++idx] = getWebFormUrl(task.properties.survey_ident,
		task.properties.update_id,
		task.properties.initial_data_source,
		task.properties.id,
		task.properties.a_id);
	tab[++idx] = '" target="_blank">'
	tab[++idx] = '<i class="fa fa-file-text"></i>';	// Edit existing data
	tab[++idx] = '</a>';

	return tab.join('');
}

function getWebFormUrl(form_ident, update_id, initial_data_source, taskId, assignmentId) {
	var url,
		hasParams = false;

	var initial_data_souce = initial_data_source || 'none';

	url = "/webForm/" + form_ident;

	if (update_id && initial_data_source === 'survey') {
		url += "?datakey=instanceid&datakeyvalue=" + encodeURIComponent(update_id);
		url += "&viewOnly=true"
		hasParams = true;
	} else {
		url += '?taskkey=';
		url += taskId;
		hasParams = true;
	}
	url += (hasParams ? '&' : '?');
	url += 'assignment_id=';
	url += assignmentId;

	return url;
}

function taskReport(taskGroup) {
	var tz = Intl.DateTimeFormat().resolvedOptions().timeZone,
		tzParam = "",
		url = '/surveyKPI/tasks/xls/' + taskGroup,
		hasParam = false,
		statusFilterArray = $('#status_filter').val(),
		period_filter = $('#period').val();

	// Add parameters
	if (tz) {
		url += (hasParam ? '&' : '?') + "tz=" + encodeURIComponent(tz);
		hasParam = true;
	}
	if(statusFilterArray) {
		url += (hasParam ? '&' : '?') + 'inc_status=' + statusFilterArray.join(',');
		hasParam = true;
	}
	if(period_filter) {
		url += (hasParam ? '&' : '?') + 'period=' + period_filter;
		hasParam = true;
	}

	downloadFile(url);
}

/*
 * Check to see if the status of the task means it should be included
 */
function includeByStatus(statusFilter, task, excludeZeroOrigin) {

	var include = statusFilter.indexOf(task.properties.status) >= 0;
	if(!include) {
		// check for late
		if(task.properties.status === 'accepted' && isLate(task.properties.to) && statusFilter.indexOf("late") >= 0) {
			include = true;
		}
	}
	if(include && excludeZeroOrigin) {
		// Remove points with 0,0 coordinates
		include = false;
		if(task.geometry) {
			include = true;
			if(task.geometry.type === "Point" && task.geometry.coordinates[0] == 0 && task.geometry.coordinates[1] == 0) {
				include = false;
			}
		}
	}

	return include;
}

/*
 * Return true if this question stores its data in a text type column
 */
function isTextStorageType(type) {
	return type === "string" || type === "select1" || type === "barcode" || type === "calculate"
		|| type === "conversation"
		|| type === "child_form" || type === "parent_form";
}

/*
 * Get surveys in the same bundle
 */
function getGroupSurveys(surveyId, callback, surveyVal) {

	var url = "/surveyKPI/surveyResults/" + surveyId + "/groups",
		survey = surveyId;

	if(surveyId) {

		if(gTasks.cache.groupSurveys[surveyId]) {
			if(typeof callback === 'function') {
				callback(gTasks.cache.groupSurveys[surveyId], surveyVal);
			}
		} else {
			addHourglass();
			$.ajax({
				url: url,
				dataType: 'json',
				cache: false,
				success: function (data) {
					removeHourglass();
					if(handleLogout(data)) {
						gTasks.cache.groupSurveys[surveyId] = data;
						if (typeof callback === 'function') {
							callback(data, surveyVal);
						}
					}
				},
				error: function (xhr, textStatus, err) {
					removeHourglass();
					if(handleLogout(xhr.responseText)) {
						if (xhr.readyState == 0 || xhr.status == 0) {
							return;  // Not an error
						} else {
							console.log(localise.set["c_error"] + ": " + err);
						}
					}
				}
			});
		}
	}
}

/*
 * Update a selector that is used for any data survey in a group that is not an oversight form
 */
function setGroupSelector(data, surveyVal) {
	var $elemGroups = $('#survey_case, #tp_form_name, #not_form_name');

	var i,
		item,
		h = [],
		idx = -1;

	for (i = 0; i < data.length; i++) {
		item = data[i];

		if (item.dataSurvey) {
			h[++idx] = '<option value="';
			h[++idx] = item.surveyIdent;
			h[++idx] = '">';
			h[++idx] = htmlEncode(item.surveyName);
			h[++idx] = '</option>';

			if(!surveyVal) {
				surveyVal = item.surveyIdent;
			}
		}
	}

	$elemGroups.empty().html(h.join(''));
	if(surveyVal) {
		$elemGroups.val(surveyVal).change();
	}

}

function showOversightSurveys(data) {
	var i,
		item,
		h = [],
		idx = -1,
		surveyId = $('#survey').val(),
		count = 0;

	$('#oversight_survey').empty();

	for (i = 0; i < data.length; i++) {
		item = data[i];

		if (item.oversightSurvey && item.sId != surveyId) {
			h[++idx] = '<option value="';
			h[++idx] = item.surveyIdent;
			h[++idx] = '">';
			h[++idx] = htmlEncode(item.surveyName);
			h[++idx] = '</option>';

			if(count == 0) {
				if(gSelectedOversightSurvey) {
					getOversightQuestionList(gSelectedOversightSurvey, showOversightQuestions);
				} else {
					getOversightQuestionList(item.surveyIdent, showOversightQuestions);
				}
			}
			count++;
		}
	}

	if(count == 0) {
		$('.update_options_msg').html(localise.set["n_no_oversight"]);
		$('.update_options_msg').show();
	} else {
		$('.update_options_msg').hide();
	}
	$('#oversight_survey').empty().html(h.join(''));
	if(gSelectedOversightSurvey) {
		$('#oversight_survey').val(gSelectedOversightSurvey);
	}
}

//Function to get the question list
function getOversightQuestionList(sIdent, callback) {

	var url = "/surveyKPI/questionListIdent/" + sIdent + "/none?exc_read_only=false&inc_meta=false";

	if(window.oversightQuestions[sIdent]) {
		callback(window.oversightQuestions[sIdent]);
	} else {
		addHourglass();
		$.ajax({
			url: url,
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					window.oversightQuestions[sIdent] = data;
					callback(data);
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert("Error: Failed to get list of questions: " + err);
					}
				}
			}
		});
	}

}

function showOversightQuestions(data) {
	var i,
		item,
		h = [],
		idx = -1;

	for (i = 0; i < data.length; i++) {
		item = data[i];

		h[++idx] = '<option value="';
		h[++idx] = item.name;
		h[++idx] = '">';
		h[++idx] = htmlEncode(item.name);
		h[++idx] = '</option>';

	}

	$('#update_question').empty().html(h.join(''));
	if(gSelectedOversightQuestion) {
		$('#update_question').val(gSelectedOversightQuestion);
	}
}

/*
 * Convert system names for meta data into human names
 */
function translateKey(key) {
	if(key === "_device") {
		key = localise.set["c_device"];  //"Device";
	} else if (key === "_user") {
		key = localise.set["c_user"];  // "Submitted By";
	} else if (key === "_start") {
		key = localise.set["_start"] + " (" + localise.set["c_lt"] +")"; // "Start Survey";
	} else if (key === "_end") {
		key = key = localise.set["_end"] + " (" + localise.set["c_lt"] +")";  // "End Survey";
	} else if (key === "Upload Time") {
		key = key = localise.set[key] + " (" + localise.set["c_lt"] +")";
	} else if (key === "_scheduled_start") {
		key = key = localise.set[key] + " (" + localise.set["c_lt"] +")";
	} else if (key === "_bad") {
		key = localise.set["a_mb"];         // "Marked Bad";
	} else if (key === "_bad_reason") {
		key = localise.set["c_reason"];     // "Reason";
	} else if (key === "_complete") {
		key = localise.set["c_complete"];	// "Complete";
	}

	return key;
}

/*
 * Convert system names for meta values into human values
 */
function translateKeyValue(key, value) {

	if (key === "_bad") {
		if(value === "t") {
			value = localise.set["c_yes"];   // "Yes";
		} else {
			value = localise.set["c_no"];   // "No";
		}
	} else if (key === "_complete") {
		value = (value === "t") ? localise.set["c_yes"] : localise.set["c_no"];
	}

	return value;

}

function addCacheBuster(url) {
	var cb;
	if(url.indexOf("?") >= 0) {
		cb = "&";
	} else {
		cb = "?";
	}
	return cb + "_v=" + new Date().getTime().toString();
}

function getAppearanceParams(appearance) {

	var response = {};

	var idx1 = appearance.indexOf('(');
	var idx2 = appearance.lastIndexOf(')');
	var params = appearance.substring(idx1 + 1, idx2);
	var paramsArray = [];
	if(params) {
		paramsArray = params.split(',');
	}

	response.length = paramsArray.length;
	if(paramsArray.length > 0) {

		// 1. First parameter is the filename
		var filename = paramsArray[0].trim();
		response.filename = filename.replace(/'/g, "");

		response.filter = '';    // default
		if(paramsArray.length > 1) {
			// Second parameter is the filter
			response.filter = paramsArray[1].trim();
			response.filter = response.filter.replace(/'/g, "");
		}

		if(response.filter === 'eval') {
			if (paramsArray.length > 2) {
				// Third parameter for an evaluation type function is the expression
				// For an expression type filter only remove the first and last single quote if they exist
				response.expression = paramsArray[2].trim();
				if(response.expression.charAt(0) == '\'') {
					response.expression = response.expression.substring(1);
				}
				if(response.expression.charAt(response.expression.length - 1) == '\'') {
					response.expression = response.expression.substring(0, response.expression.length - 1);
				}
			}
		} else {

			if (paramsArray.length > 2) {
				// Third parameter is the filter column
				response.filter_column = paramsArray[2].trim();
				response.filter_column = response.filter_column.replace(/'/g, "");
			}

			if (paramsArray.length > 3) {
				// Fourth parameter is the filter value
				response.filter_value = paramsArray[3].trim();
				response.filter_value = response.filter_value.replace(/'/g, "");
			}

			if (paramsArray.length > 4) {
				// Fifth parameter is the second filter column
				response.second_filter_column = paramsArray[4].trim();
				response.second_filter_column = response.second_filter_column.replace(/'/g, "");
			}


			if (paramsArray.length > 5) {
				// Sixth parameter is the filter value
				response.second_filter_value = paramsArray[5].trim();
				response.second_filter_value = response.second_filter_value.replace(/'/g, "");
			}
		}

	}
	return response;
}

/*
 * Tokenize the arguments of a single pulldata()/lookup() function call.
 * Quote and parenthesis aware so commas inside quoted strings or nested
 * function calls do not split arguments.
 * Returns { fn: 'pulldata'|'lookup', args: [{value, quoted}] } or undefined
 * if the input is not a single recognised call.
 */
function tokenizePulldataArgs(calc) {
	if(!calc) {
		return undefined;
	}
	var s = calc.trim();
	var m = s.match(/^(pulldata|lookup)\s*\(/i);
	if(!m) {
		return undefined;
	}
	var fn = m[1].toLowerCase();
	var open = s.indexOf('(');

	// Walk to the matching close paren, tracking quotes and nesting
	var depth = 0;
	var inQuote = false;
	var quoteChar = '';
	var close = -1;
	var i;
	var c;
	for(i = open; i < s.length; i++) {
		c = s.charAt(i);
		if(inQuote) {
			if(c === quoteChar) {
				inQuote = false;
			}
		} else if(c === '\'' || c === '"') {
			inQuote = true;
			quoteChar = c;
		} else if(c === '(') {
			depth++;
		} else if(c === ')') {
			depth--;
			if(depth === 0) {
				close = i;
				break;
			}
		}
	}
	if(close < 0) {
		return undefined;
	}

	// Anything other than whitespace after the closing paren means it is not a single call
	if(s.substring(close + 1).trim().length > 0) {
		return undefined;
	}

	// Split the inner arguments on top level commas only
	var inner = s.substring(open + 1, close);
	var args = [];
	var cur = '';
	var curQuoted = false;
	depth = 0;
	inQuote = false;
	quoteChar = '';
	for(i = 0; i < inner.length; i++) {
		c = inner.charAt(i);
		if(inQuote) {
			if(c === quoteChar) {
				inQuote = false;
			} else {
				cur += c;
			}
		} else if(c === '\'' || c === '"') {
			inQuote = true;
			quoteChar = c;
			curQuoted = true;
		} else if(c === '(') {
			depth++;
			cur += c;
		} else if(c === ')') {
			depth--;
			cur += c;
		} else if(c === ',' && depth === 0) {
			args.push({ value: cur.trim(), quoted: curQuoted });
			cur = '';
			curQuoted = false;
		} else {
			cur += c;
		}
	}
	if(cur.trim().length > 0 || args.length > 0) {
		args.push({ value: cur.trim(), quoted: curQuoted });
	}

	return { fn: fn, args: args };
}

/*
 * The pulldata builder button is only available when the calculation is empty
 * or holds exactly one pulldata()/lookup() function call.
 */
function isEditablePulldata(calc) {
	if(!calc || calc.trim().length === 0) {
		return true;
	}
	return !!tokenizePulldataArgs(calc);
}

function getQuestionType(schema, qname) {
	var i;
	for(i = 0; i < schema.columns.length; i++) {
		if(schema.columns[i].question_name == qname) {
			return schema.columns[i].type;
		}
	}
}

function getTrailData(projectId, userId, startDate, endDate, callback, tz, mps) {

	var url = '/surveyKPI/usertrail/trail' +
		'?userId=' + userId +
		'&startDate=' + startDate +
		'&endDate=' + endDate +
		'&mps=' + (mps || 0) +
		(tz ? "&tz=" + tz : "");

	addHourglass();
	$.ajax({
		url: url,
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				callback(data);
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert("Error: Failed to get user trail: " + err);
				}
			}
		}
	});
}

/*
 * Reports
 */
function executeUsageReport(oId) {

	var usageMsec = $('#usageDate').data("DateTimePicker").date(),
		d = new Date(usageMsec),
		month = d.getMonth() + 1,
		year = d.getFullYear(),
		incTemp = $('#usage_inc_temp').prop('checked'),
		incAllTime = $('#usage_inc_alltime').prop('checked'),
		byProject = $('#usage_by_project').prop('checked'),
		bySurvey = $('#usage_by_survey').prop('checked'),
		byDevice = $('#usage_by_device').prop('checked'),
		i;

	var reportName = localise.set["u_usage"] + "_";

	// Add the organisation name
	if(oId > 0 && globals.gLoggedInUser.orgs.length > 0) {
		for(i = 0; i < globals.gLoggedInUser.orgs.length; i++) {
			if(globals.gLoggedInUser.orgs[i].id == oId) {
				reportName += globals.gLoggedInUser.orgs[i].name + "_";
				break;
			}
		}
	}

	if(byProject) {
		reportName += localise.set["c_project"];
	} else if(bySurvey) {
		reportName += localise.set["c_survey"];
	} else if(byDevice) {
		reportName += localise.set["c_device"];
	} else {
		reportName += localise.set["c_user"];
	}
	reportName += "_" + year + "_" + month;
	reportName = reportName.replaceAll(' ', '_');

	var reportObj = {
		report_type: 'u_usage',
		report_name: reportName,
		pId: 0,
		params: {
			oId: oId,
			byProject: byProject,
			bySurvey: bySurvey,
			byDevice: byDevice,
			month: month,
			year: year,
			incTemp: incTemp,
			incAllTime: incAllTime
		}
	}

	var tzString = globals.gTimezone ? "?tz=" + encodeURIComponent(globals.gTimezone) : "";

	addHourglass();
	$.ajax({
		type: "POST",
		cache: false,
		dataType: 'text',
		contentType: "application/x-www-form-urlencoded",
		url: "/surveyKPI/background_report" + tzString,
		data: { report: JSON.stringify(reportObj) },
		success: function(data, status) {
			if(handleLogout(data)) {
				removeHourglass();
				alert(localise.set["msg_ds_s_r"]);
			}
		}, error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["msg_err_save"] + xhr.responseText);	// alerts htmlencode
				}
			}
		}
	});

}

function executeSurveyReport(oId) {

	var i;

	var reportName = localise.set["c_survey"];

	// Add the organisation name
	if(oId > 0 && globals.gLoggedInUser.orgs.length > 0) {
		for(i = 0; i < globals.gLoggedInUser.orgs.length; i++) {
			if(globals.gLoggedInUser.orgs[i].id == oId) {
				reportName += globals.gLoggedInUser.orgs[i].name + "_";
				break;
			}
		}
	}

	var reportObj = {
		report_type: 'survey',
		report_name: reportName,
		params: {
			oId: oId
		}
	}

	var tzString = globals.gTimezone ? "?tz=" + encodeURIComponent(globals.gTimezone) : "";

	addHourglass();
	$.ajax({
		type: "POST",
		cache: false,
		dataType: 'text',
		contentType: "application/x-www-form-urlencoded",
		url: "/surveyKPI/background_report" + tzString,
		data: { report: JSON.stringify(reportObj) },
		success: function(data, status) {
			if(handleLogout(data)) {
				removeHourglass();
				alert(localise.set["msg_ds_s_r"]);
			}
		}, error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["msg_err_save"] + xhr.responseText);	// alerts htmlencode
				}
			}
		}
	});

}
function executeAttendanceReport(oId) {

	var attendanceMsec = $('#attendanceDate').data("DateTimePicker").date(),
		d = new Date(attendanceMsec),
		day = d.getDate(),
		month = d.getMonth() + 1,
		year = d.getFullYear(),
		i;

	var reportName = localise.set["u_attendance"] + "_";

	// Add the organisation name
	if(oId > 0 && globals.gLoggedInUser.orgs.length > 0) {
		for(i = 0; i < globals.gLoggedInUser.orgs.length; i++) {
			if(globals.gLoggedInUser.orgs[i].id == oId) {
				reportName += globals.gLoggedInUser.orgs[i].name + "_";
				break;
			}
		}
	}

	reportName += "_" + year + "_" + month + "_" + day;
	reportName = reportName.replaceAll(' ', '_');

	var reportObj = {
		report_type: 'u_attendance',
		report_name: reportName,
		pId: 0,
		params: {
			oId: oId,
			month: month,
			year: year,
			day: day
		}
	}

	var tzString = globals.gTimezone ? "?tz=" + encodeURIComponent(globals.gTimezone) : "";

	addHourglass();
	$.ajax({
		type: "POST",
		cache: false,
		dataType: 'text',
		contentType: "application/x-www-form-urlencoded",
		url: "/surveyKPI/background_report" + tzString,
		data: { report: JSON.stringify(reportObj) },
		success: function(data, status) {
			removeHourglass();
			if(handleLogout(data)) {
				alert(localise.set["msg_ds_s_r"]);
			}
		}, error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["msg_err_save"] + " " + xhr.responseText);  // alerts htmlencode
				}
			}
		}
	});

}

/*
 * Decode escaped HTML
 * From https://stackoverflow.com/questions/1912501/unescape-html-entities-in-javascript
 */
function htmlDecode(input) {
	var doc = new DOMParser().parseFromString(input, "text/html");
	return doc.documentElement.textContent;
}

/*
 * Format a conversation, held as a json array of messages
 * mode
 *   summary - one line: direction, channel, message count and the latest message, for a table that does not wrap text
 *   compact - the latest few messages as a chat, for a table cell
 *   full    - the whole conversation as a chat (default)
 * Messages are shown oldest first, the chat opens scrolled to the newest
 * Used by the console and the analysis page
 */
var CONV_COMPACT_COUNT = 3;
function formatConversation(val, inEdit, mode) {
	if(window.gEditRecord) {
		window.gEditRecord.contacts = {};
	}
	if(!(val && val.length > 0 && val !== 'undefined' && val[0] === '[')) {	// Only convert if the data is a json array, otherwise has already been converted
		return val;
	}

	var conv;
	try {
		conv = JSON.parse(val);
	} catch (e) {
		console.log("Error converting: " + val);
		console.log(e);
		// Ignore malformed json
	}
	if (!conv || conv.length === 0) {
		return "";
	}

	mode = mode || 'full';
	var h = [],
		idx = -1,
		j;

	if(inEdit) {
		for (j = 0; j < conv.length; j++) {
			window.gEditRecord.contacts[conv[j].theirNumber] = {
				channel: conv[j].channel
			};
		}
	}

	if(mode === 'summary') {
		var last = conv[conv.length - 1];
		h[++idx] = '<span class="conv-summary" title="' + htmlEncode(last.msg) + '">';
		h[++idx] = conversationIcons(last);
		h[++idx] = ' <i class="fas fa-comments" aria-hidden="true"></i> ' + conv.length;
		if(last.ts) {
			h[++idx] = ' &middot; <time datetime="' + htmlEncode(last.ts) + '">' + htmlEncode(last.ts) + '</time>';
		}
		h[++idx] = ' &middot; ' + htmlEncode(last.msg);
		h[++idx] = '</span>';
		return h.join('');
	}

	var first = 0;
	if(mode === 'compact' && conv.length > CONV_COMPACT_COUNT) {
		first = conv.length - CONV_COMPACT_COUNT;
	}

	// column-reverse on the outer div opens the chat scrolled to the bottom, where the newest message is
	h[++idx] = '<div class="conv conv-' + mode + '"><div>';
	if(first > 0) {
		h[++idx] = '<div class="conv-earlier">' + htmlEncode((localise.set["conv_earlier"] || "%s earlier messages").replace("%s", first)) + '</div>';
	}
	for (j = first; j < conv.length; j++) {
		var css = conv[j].inbound ? 'conv-from' : 'conv-to',
			justify = conv[j].inbound ? 'justify-content-start' : 'justify-content-end',
			respond = (inEdit && conv[j].inbound) ? 'respond' : '';

		css += ' ' + (conv[j].channel || 'sms');	// Default style
		h[++idx] = '<div class="d-flex flex-row ' + justify + ' ' + respond + ' mb-1 message"' + (inEdit ? ' data-idx="' + j + '"' : '') + '>';
		h[++idx] = '<div class="conv-bubble p-1 border ' + css + '">';
		h[++idx] = '<div class="conv-meta">' + conversationIcons(conv[j]);
		if (conv[j].ts) {
			h[++idx] = ' <time datetime="' + htmlEncode(conv[j].ts) + '">' + htmlEncode(conv[j].ts) + '</time>';
		}
		if (conv[j].theirNumber) {
			h[++idx] = ' <dest>' + htmlEncode(conv[j].theirNumber) + '</dest>';
		}
		h[++idx] = '</div>';
		h[++idx] = htmlEncode(conv[j].msg);
		h[++idx] = '</div>';
		h[++idx] = '</div>';
	}
	h[++idx] = '</div></div>';
	return h.join('');
}

/*
 * Direction and channel of a message as icons, with text for screen readers, so colour is not the only cue
 */
function conversationIcons(msg) {
	var dir = msg.inbound ? (localise.set["c_received"] || "Received") : (localise.set["mo_sent"] || "Sent"),
		channel = msg.channel || 'sms',
		channelIcon = channel === 'whatsapp' ? 'fab fa-whatsapp' : (channel === 'email' ? 'fas fa-envelope' : 'fas fa-sms');

	return '<i class="fas ' + (msg.inbound ? 'fa-arrow-left' : 'fa-arrow-right') + '" title="' + htmlEncode(dir) + '" aria-hidden="true"></i>'
		+ '<span class="visually-hidden">' + htmlEncode(dir) + '</span> '
		+ '<i class="' + channelIcon + '" title="' + htmlEncode(channel) + '" aria-hidden="true"></i>'
		+ '<span class="visually-hidden">' + htmlEncode(channel) + '</span>';
}

/*
 * A path on this site to go to, from a parameter such as "return", or undefined if it is not one
 * Resolved the way the browser will, rather than checking characters, as the browser strips
 * tabs and newlines so "/\t/evil.com" becomes "//evil.com".  twoFactor.js has its own copy as it
 * is not part of a bundle.
 */
function localPath(path) {
	var url;
	if(!path || path.charAt(0) !== '/') {
		return undefined;
	}
	try {
		url = new URL(path, window.location.origin);
	} catch (e) {
		return undefined;
	}
	if(url.origin !== window.location.origin) {
		return undefined;
	}
	return url.pathname + url.search + url.hash;
}

/*
 * Encode text for inclusion in HTML
 * Empty, false, null and undefined give an empty string, rather than undefined which reads as the word "undefined"
 * once it is joined into markup.  A number, including 0, is encoded as its text
 * Quotes are encoded too, so the result is safe inside an attribute value, not just element content
 */
function htmlEncode(input) {
	if(input === undefined || input === null || input === '' || input === false) {
		return '';
	}
	return String(input)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/*
 * Get the list of users from the server
 */
function getEligibleUsers(sIdent, isNotification, roleId, callback) {

	if(!roleId && window.gTasks && window.gTasks.cache.eligibleUsers[sIdent]) {
		fillUsersList(isNotification, window.gTasks && window.gTasks.cache.eligibleUsers[sIdent]);
		if(callback) callback();
	} else if(sIdent) {
		addHourglass();
		var url = "/surveyKPI/userList/survey/" + sIdent;
		if(roleId) { url += "?role=" + roleId; }
		$.ajax({
			url: url,
			dataType: 'json',
			cache: false,
			success: function (data) {
				removeHourglass();
				if(handleLogout(data)) {
					if(!roleId) {
						window.gTasks.cache.eligibleUsers[sIdent] = data;
					}
					fillUsersList(isNotification, data);
					if(callback) callback();
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else if (err == 403) {
						return;  // Ignore errors where the survey cannot be found. The survey requested may be the global default current survey which may be out of date
					} else {
						alert(localise.set["error"] + ": " + err);
					}
				}
			}
		});
	}
}

/*
 * Fill a list with the users who can be selected
 */
function fillUsersList(isNotification, data) {
	var h = [],
		idx = -1,
		$elem = $('#user_to_assign'),
		i;

	$elem.empty();

	h[++idx] = '<option value="_none">';
	h[++idx] = localise.set["c_none"];
	h[++idx] = '</option>';

	if (isNotification) {
		h[++idx] = '<option value="_submitter">';
		h[++idx] = localise.set["c_submitter"];
		h[++idx] = '</option>';

		h[++idx] = '<option value="_data">';
		h[++idx] = localise.set["t_ad"];
		h[++idx] = '</option>';
	}

	if (data && data.length > 0) {
		for (i = 0; i < data.length; i++) {
			h[++idx] = '<option value="';
			h[++idx] = htmlEncode(data[i].ident);
			h[++idx] = '">';
			h[++idx] = htmlEncode(data[i].name);
			h[++idx] = '</option>';
		}
	}
	$elem.html(h.join(''));

	if (typeof gEligibleUser !== 'undefined') {
		$elem.val(gEligibleUser);
	}
	refreshSearchableSelect($elem);
}

/*
 * Convert a select into a searchable combo where the user can type to filter the list
 * The original select is kept in the DOM (hidden) so existing val() / change() code keeps working
 */
function makeSearchableSelect(selector) {

	var $sel = $(selector);
	if($sel.length === 0 || $sel.data('ss_on')) {
		return;
	}
	$sel.data('ss_on', true);

	var selId = $sel.attr('id'),
		$wrap = $('<div class="ss_wrap"></div>'),
		$input = $('<input type="text" class="form-control ss_input" autocomplete="off" spellcheck="false">'),
		$menu = $('<div class="ss_menu"></div>');

	$input.attr('placeholder', localise.set["c_search"]);
	if(selId) {
		$input.attr('id', selId + '_ss_input');
		$('label[for="' + selId + '"]').attr('for', selId + '_ss_input');
	}

	$sel.after($wrap);
	$wrap.append($sel).append($input).append($menu);
	$sel.addClass('ss_hidden');
	$input.val($sel.find('option:selected').text());

	function openMenu() {
		ssRenderMenu($sel, $menu, undefined);
		$wrap.addClass('ss_open');
		$input.val('');			// Clear so typing filters the whole list, the current value stays highlighted in the menu
	}

	function closeMenu() {
		$wrap.removeClass('ss_open');
		$input.val($sel.find('option:selected').text());
	}

	function choose(val) {
		$wrap.removeClass('ss_open');
		$sel.val(val).change();		// change() syncs the input text and runs any application handlers
	}

	function moveActive(dir) {
		var $items = $menu.find('.ss_item'),
			i;
		if($items.length === 0) {
			return;
		}
		i = $items.index($menu.find('.ss_item.ss_active')) + dir;
		if(i < 0) {
			i = $items.length - 1;
		} else if(i >= $items.length) {
			i = 0;
		}
		$items.removeClass('ss_active');
		ssScrollIntoView($menu, $items.eq(i).addClass('ss_active'));
	}

	// Keep the visible input in step with programmatic changes to the select
	$sel.on('change', function() {
		if(!$wrap.hasClass('ss_open')) {
			$input.val($sel.find('option:selected').text());
		}
	});

	$input.on('focus click', function() {
		if(!$wrap.hasClass('ss_open')) {
			openMenu();
		}
	});

	$input.on('input', function() {
		ssRenderMenu($sel, $menu, $input.val());
		$wrap.addClass('ss_open');
	});

	$input.on('keydown', function(e) {
		var $active;
		if(e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if(!$wrap.hasClass('ss_open')) {
				openMenu();
			} else {
				moveActive(e.key === 'ArrowDown' ? 1 : -1);
			}
		} else if(e.key === 'Enter') {
			if($wrap.hasClass('ss_open')) {
				e.preventDefault();
				$active = $menu.find('.ss_item.ss_active');
				if($active.length === 0) {
					$active = $menu.find('.ss_item').first();		// Take the first / only match
				}
				if($active.length > 0) {
					choose($active.attr('data-value'));
				} else {
					closeMenu();
				}
			}
		} else if(e.key === 'Escape') {
			if($wrap.hasClass('ss_open')) {
				e.stopPropagation();		// Don't close the enclosing dialog
				closeMenu();
			}
		}
	});

	$input.on('blur', function() {
		closeMenu();
	});

	$menu.on('mousedown', '.ss_item', function(e) {
		e.preventDefault();			// Keep focus on the input so blur does not fight the click
		choose($(this).attr('data-value'));
	});
}

/*
 * Update the text shown by a searchable select after its options or value have changed
 * Does nothing if the select has not been made searchable
 */
function refreshSearchableSelect(selector) {
	var $sel = $(selector);
	if($sel.data('ss_on')) {
		$sel.closest('.ss_wrap').find('.ss_input').val($sel.find('option:selected').text());
	}
}

function ssRenderMenu($sel, $menu, filter) {
	var f = (filter || '').toLowerCase().trim(),
		cur = $sel.val(),
		h = [],
		idx = -1;

	$sel.find('option').each(function() {
		var txt = $(this).text(),
			val = $(this).val();
		if(f.length === 0 || txt.toLowerCase().indexOf(f) >= 0) {
			h[++idx] = '<div class="ss_item';
			h[++idx] = (val === cur) ? ' ss_selected' : '';
			h[++idx] = '" data-value="';
			h[++idx] = htmlEncode(val) || '';
			h[++idx] = '">';
			h[++idx] = htmlEncode(txt) || '';
			h[++idx] = '</div>';
		}
	});
	if(idx < 0) {
		h[++idx] = '<div class="ss_empty">' + localise.set["c_no_matches"] + '</div>';
	}
	$menu.html(h.join(''));
	$menu.scrollTop(0);
	ssScrollIntoView($menu, $menu.find('.ss_item.ss_selected').first());
}

function ssScrollIntoView($menu, $item) {
	if($item.length === 0) {
		return;
	}
	var top = $item.position().top,
		h = $item.outerHeight(),
		mh = $menu.height();

	if(top < 0) {
		$menu.scrollTop($menu.scrollTop() + top);
	} else if(top + h > mh) {
		$menu.scrollTop($menu.scrollTop() + top + h - mh);
	}
}

/*
 * Load roles into #role_to_assign_notif for escalate assignment
 */
function loadRolesForEscalate() {
	var $sel = $('#role_to_assign_notif');
	if($sel.length === 0 || $sel.find('option').length > 0) return; // already loaded
	$.ajax({
		url: "/surveyKPI/role/roles/names",
		cache: false,
		success: function(data) {
			$sel.empty();
			var h = [], idx = -1;
			if(data && data.length > 0) {
				for(var i = 0; i < data.length; i++) {
					h[++idx] = '<option value="' + data[i].id + '">' + htmlEncode(data[i].name) + '</option>';
				}
			}
			$sel.html(h.join(''));
		}
	});
}

/*
 * Restore role-type assignment state when editing an escalate notification.
 * Call after setting remote_user on the form.
 */
function restoreEscalateAssignType(remoteUser) {
	if(remoteUser && remoteUser.indexOf('_role:') === 0) {
		var roleId = remoteUser.substring(6);
		$('#esc_assign_user_type').removeClass('active');
		$('#esc_assign_role_type').addClass('active');
		applyEscalateAssignType();
		loadRolesForEscalate();
		// Defer select value until options are populated
		setTimeout(function() { $('#role_to_assign_notif').val(roleId); }, 300);
	} else {
		$('#esc_assign_user_type').addClass('active');
		$('#esc_assign_role_type').removeClass('active');
		applyEscalateAssignType();
	}
}

/*
 * Show the user or the role assignment row according to the selected assign type
 * Both rows have the escalate_options / reference_options class so any show() of that
 * class reveals them both - call this afterwards to hide the one not in use
 */
function applyEscalateAssignType() {
	var target = $('#target').val();
	if(target !== 'escalate' && target !== 'reference') {
		$('#esc_user_row, #esc_role_row').hide();	// The assign rows only apply to escalate and reference targets
		return;
	}
	if($('#esc_assign_role_type').hasClass('active')) {
		$('#esc_user_row').hide();
		$('#esc_role_row').show();
	} else {
		$('#esc_user_row').show();
		$('#esc_role_row').hide();
	}
}

/*
 * Return true if the passed in value is accepted by xlsFormConverter
 */
function isValidODKQuestionName(val) {

	var sqlCheck = /^[A-Za-z_][A-Za-z0-9_\-\.]*$/;
	return sqlCheck.test(val);
}

function isValidODKOptionName(val) {

	var sqlCheck = /^[A-Za-z0-9_@&\-\.\+\(\),%:\/ ]*$/;
	return sqlCheck.test(val);
}

/*
 * Check item names such as; a username or an organisation name for invalid characters
 */
function validGeneralName(val) {

	if(val.indexOf('<') >= 0 || val.indexOf('>') >= 0) {
		return false;
	}
	return true;
}

/*
 * Get the names of referenced questions in the passed in string
 */
function getReferenceNames(elem, refQuestions) {
	var names = [],
		reg = /\$\{[A-Za-z_][A-Za-z0-9_\-\.]*\}/g,
		i,
		name;

	if (elem) {
		names = elem.match(reg);
		if(names) {
			for(i = 0; i < names.length; i++) {
				if(names[i].length > 3) {
					name = names[i].substring(2, names[i].length - 1);		// Remove the curly brackets
					refQuestions[name] = {
						name: name,
						exists: false
					};
				}
			}
		}
	}
}

/*
 * Add an exists flag to each question in the references object
 */
function checkExistenceOfReferences(refQuestions, survey) {

	var refCount = 0,
		i = 0,
		j = 0,
		name,
		form;

	for (name in refQuestions) {
		if (refQuestions.hasOwnProperty(name)) {
			refCount++;
		}
	}

	if(refCount > 0) {

		for (i = 0; i < survey.forms.length; i++) {
			form = survey.forms[i];
			for (j = 0; j < form.questions.length; j++) {
				var otherItem = form.questions[j];
				var questionType = otherItem.type;
				if (!otherItem.deleted && !otherItem.soft_deleted && questionType !== "end group") {
					otherItem = form.questions[j];

					for (name in refQuestions) {
						if (refQuestions.hasOwnProperty(name)) {
							if (name === otherItem.name) {
								refQuestions[name].exists = true;
								break;
							}
						}
					}
				}
			}
		}

		// Check against preloads
		console.log("check against preloads");
		if (survey.meta) {
			for (i = 0; i < survey.meta.length; i++) {
				for (name in refQuestions) {
					if (name === survey.meta[i].name) {
						refQuestions[name].exists = true;
					}
				}
			}
		}
	}
	return refCount;
}

function checkLoggedIn(callback) {
	$.ajax({
		cache: false,
		url: "/authenticate/login.txt",
		success: function (data) {
			if(handleLogout(data)) {
				callback();
			}

		}, error: function (data, status) {
			if(handleLogout(data.responseText)) {
				alert(data);
			}
		}
	});
}

/*
 * Respond to a logged out redirect
 */
/*
 * Send the user to the two factor challenge, remembering where they were going.
 *
 * Every service call goes through handleLogout(), so putting the redirect there covers
 * every console page without each one having to check.
 */
function goToTwoFactor() {
	if(window.location.pathname === '/app/twoFactor.html') {
		return;		// Already there - do not loop
	}
	window.location.href = '/app/twoFactor.html?next='
		+ encodeURIComponent(window.location.pathname + window.location.search);
}

/*
 * Two factor authentication is required of the user and has not been set up.  Once the due date
 * has passed send them to set it up, before then show a banner with the date.
 * Returns true if the page is being left.
 */
function checkTwoFactorDue(user) {
	if(!user || !user.twoFactorEnrolRequired || !user.twoFactorDue) {
		return false;
	}
	var due = new Date(user.twoFactorDue);
	if(isNaN(due.getTime())) {
		return false;
	}
	if(due.getTime() <= Date.now()) {
		goToTwoFactor();
		return true;
	}
	if(sessionStorage.getItem('smap_2fa_later') === 'true' || $('#two_factor_banner').length > 0) {
		return false;
	}

	var $banner = $('<div id="two_factor_banner" class="alert alert-warning d-flex align-items-center mb-0" role="alert"></div>');
	$banner.append($('<span class="me-3"></span>').text(
		localise.set["c_2fa_due_banner"].replace("%s1", due.toLocaleDateString())));
	$banner.append($('<a class="btn btn-sm btn-primary me-2"></a>')
		.text(localise.set["c_2fa_setup"])
		.attr('href', '/app/twoFactor.html?next=' + encodeURIComponent(window.location.pathname + window.location.search)));
	$banner.append($('<button type="button" class="btn btn-sm btn-secondary"></button>')
		.text(localise.set["c_2fa_later"])
		.on('click', function() {
			sessionStorage.setItem('smap_2fa_later', 'true');
			$('#two_factor_banner').remove();
		}));
	$('body').prepend($banner);
	return false;
}

function isTwoFactorRequired(data) {
	if(!data) {
		return false;
	}
	/*
	 * The value matters, not just the presence of the key.  Every user object carries
	 * twoFactorRequired, usually false, and a service that does not declare it produces
	 * json leaves it to be matched as text - so testing for the name alone sent users
	 * who have no two factor set up to the challenge page.
	 */
	if(typeof data === "string") {
		try {
			return JSON.parse(data).twoFactorRequired === true;
		} catch (e) {
			return /"twoFactorRequired"\s*:\s*true/.test(data);
		}
	}
	return data.twoFactorRequired === true;
}

function handleLogout(data) {

	// The password was accepted but a two factor code has not been given yet
	if(isTwoFactorRequired(data)) {
		goToTwoFactor();
		return false;
	}

	if(data) {
		if(    (data.code && data.code === 401)
			|| (data.status && data.status === 405)
			|| (data.status && data.status === 413)
			|| (typeof data === "string" && data.indexOf('"code": 401') >= 0)
			|| (typeof data === "string" && data.indexOf('Error: 401') >= 0)
			|| (typeof data === "string" && data.indexOf('Status 401 – Unauthorized') >= 0)
			|| (typeof data === "string" && data.indexOf('notloggedin.json') >= 0)
			|| (typeof data === "string" && data.toLowerCase().indexOf("method not allowed") >= 0)) {
				window.open("/login.html");
				return false;
		}

	} else if(data && (typeof data === "string" && data.indexOf('multilogon') >= 0)) {
		alert("Logon on another device detected - logging out");
		window.open("/dologout.html");
		return false;
	}
	return true;
}

export {
	gModules,
	moduleAllowed,
	hideModules,
	warnRoleNeedsMultipleAssignees,
	addDatePickList,
	addFormPickList,
	addGeomPickList,
	addCacheBuster,
	cleanFileName,
	addGoogleMapLayers,
	addHourglass,
	addTimeZoneToUrl,
	checkLoggedIn,
	createNewSurvey,
	getLocations,
	getFromLocalStorage,
	getTaskUsers,
	getBaseName,
	downloadFile,
	downloadPdf,
	enableDebugging,
	getLoggedInUser,
	getLanguageList,
	getEligibleUsers,
	loadRolesForEscalate,
	restoreEscalateAssignType,
	getFilesFromServer,
	getRoles,
	getGoogleMapApi,
	getCustomMenuClass,
	getCms,
	getTrailData,
	getGroupStatusQuestions,
	getGroupKeys,
	getGroupSurveys,
	getGroupQuestionsInSurvey,
	getSurveyDetails,
	getMapboxDefault,
	getServerSubDomainName,
	getChangeDescription,
	handleLogout,
	htmlDecode,
	htmlEncode,
	localPath,
	isBusinessServer,
	loadSurveys,
	loadSurveyIdentList,
	makeSearchableSelect,
	refreshSearchableSelect,
	localTime,
	localTimeAsDate,
	populateLanguageSelect,
	populatePdfSelect,
	openForm,
	removeHourglass,
	getAccessibleSurveys,
	getAccessibleCsvFiles,
	getAccessibleSpLists,
	getAccessibleDhis2Resources,
	saveCurrentGroupSurvey,
	saveCurrentProject,
	setInLocalStorage,
	setLocationList,
	formItemsURL,
	userItemsURL,
	userLocationsItemsURL,
	questionMetaURL,
	refreshMediaViewManage,
	refreshLocationGroups,
	includeLocation,
	uploadFiles,
	getQuestionList,
	setSurveyViewLanguages,
	setSurveyViewQuestions,
	getNotificationTypes,
	saveDhis2,
	resultsURL,
	populateTaskGroupList,
	setupNotificationDialog,
	edit_notification,
	saveEmail,
	saveSMS,
	saveDocument,
	saveWebhook,
	saveSharePointList,
	saveEscalate,
	saveReference,
	surveyChangedNotification,
	bundleSelectChanged,
	taskGroupChanged,
	setupTaskDialog,
	setGroupSelector,
	updateProjectList,
	updateConversationalSMS,
	validateEmails,
	validDates,
	getStatusClass,
	getInitialDataLink,
	getLocationIndex,
	getReferenceNames,
	checkExistenceOfReferences,
	validGeneralName,
	isValidODKOptionName,
	isValidODKQuestionName,
	shapeFormsChanged,
	getSelectedForm,
	setupUserProfile,
	setupAssignType,
	saveTask,
	includeByStatus,
	getSurveyRoles,
	isSelfRegistrationEnabled,
	getSelfRegistration,
	getViewLanguages,
	translateKey,
	translateKeyValue,
	getAppearanceParams,
	tokenizePulldataArgs,
	isEditablePulldata,
	getQuestionType,
	executeAttendanceReport,
	executeUsageReport,
	taskReport,
	getTableData,
	addLanguageOptions,
	getAvailableTimeZones,
	getQuestionsInCsvFile,
	getQuestionsInSpList,
	getColumnsInDhis2Resource,
	getQuestionsInSurvey,
	isTextStorageType,
	setLanguages,
	tokenizeAppearance,
	translateType,
	generateFile,
	displayAsImage,
	getUtcDate,
	debounceClick,
	saveConversation,
	utcTime,
	addPendingTask,
	removePendingTask,
	formatConversation
};

function debounceClick(selector, handler) {
	$(selector).off('click').on('click', function() {
		const $btn = $(this);
		if ($btn.prop('disabled')) return;
		$btn.prop('disabled', true).addClass('disabled');
		handler($btn, () => $btn.prop('disabled', false).removeClass('disabled'));
	});
}
