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

/*
 * Purpose: Manage the panels that display graphs, maps etc of results data
 */

"use strict";

import { warnRoleNeedsMultipleAssignees, addHourglass, bundleSelectChanged, checkLoggedIn, edit_notification, getEligibleUsers, getLoggedInUser, getNotificationTypes, handleLogout, htmlEncode, loadSurveys, makeSearchableSelect, populateTaskGroupList, removeHourglass, saveCurrentProject, saveDocument, saveEmail, saveEscalate, saveReference, saveDhis2, saveSMS, saveInterfaceNotification, saveWebhook, setupNotificationDialog, setupUserProfile, surveyChangedNotification, taskGroupChanged } from "common";

const $ = window.$;
const localise = window.localise;
const globals = window.globals;

window.gUpdateFwdPassword = undefined;
window.gSelectedNotification = -1;
window.gNotifications = undefined;
window.gTaskGroups = undefined;
window.oversightQuestions = {};
window.gSelectedOversightQuestion = undefined;
window.gSelectedOversightSurvey = undefined;
window.gEligibleUser = undefined;

window.gTasks = {
	cache: {
		groupSurveys: {},
		eligibleUsers: {}
	}
}

$(document).ready(function() {

		setCustomNotifications();			// Apply custom javascript

		if (typeof window.setTheme === "function") {
			window.setTheme();
		}
		setupUserProfile();
		localise.setlang();		    // Localise HTML

		// Get Notification Types for this server
		getNotificationTypes("notifications");

		// Get the user details
		getLoggedInUser(projectSet, false, true, undefined);

		// Set change function on projects
		$('#project_name').change(function() {
			globals.gCurrentProject = $('#project_name option:selected').val();
			globals.gCurrentSurvey = -1;
			globals.gCurrentTaskGroup = undefined;

			saveCurrentProject(globals.gCurrentProject,
				globals.gCurrentSurvey,
				globals.gCurrentTaskGroup);

			projectSet();
		});

		setupNotificationDialog();

		// The user list can be long - allow it to be filtered by typing
		makeSearchableSelect('#user_to_assign');

		// Enable the save notifications function
		$('#saveNotification').click(function(){saveNotification();});

		$('#addNotification').click(function(){
			edit_notification(false, -1, false);
			window.bsModalShow('#addNotificationPopup');
		});

		$('#bundle').change(function() {
			bundleSelectChanged();
		});

		// Add response to a source survey being selected
		$('#survey').change(function() {
			surveyChangedNotification(undefined, undefined, undefined, undefined, undefined, undefined);
		});

		$('#survey_case').change(function() {
			var sId = $('#survey_case option:selected').val();
			getEligibleUsers(sId, true);
		});

		// Add response to the task group being changed
		$('#task_group').change(function() {
			taskGroupChanged($('#task_group').val());
		});

		// Namespaced so it does not remove the handler added by makeSearchableSelect()
		$('#user_to_assign').off('change.notif').on('change.notif', function() {
			var user = $('#user_to_assign').val();
			console.log("User changed to: " + user);
			if(user) {
				if (user === '_data') {
					$('.assign_question').removeClass('d-none').show();
				} else {
					$('.assign_question').hide();
				}
			}
		});

		$('#email_content_ap_insert').click(function() {
			var current = $('#email_content').val();
			$('#email_content').val(current
				+ (current.length > 0 ? " " : "")
				+ $('#email_content_ap option:selected').val());
		});

		$('#m_refresh').click(function(){
			window.gTasks.cache.groupSurveys = {};
			window.gTasks.cache.eligibleUsers = {};
			getNotifications(globals.gCurrentProject);
		});
	});

	function projectSet() {

		/*
		 * A link to a notification names its project, e.g. from the operational issues report, as only
		 * the current project's notifications are listed
		 */
		const linkProject = parseInt(new URLSearchParams(window.location.search).get("project"), 10);
		if (linkProject > 0 && String(linkProject) !== String(globals.gCurrentProject)
				&& $('#project_name option[value="' + linkProject + '"]').length > 0) {
			globals.gCurrentProject = linkProject;
			$('#project_name').val(linkProject);
			saveCurrentProject(globals.gCurrentProject, -1, undefined);
		}

		populateTaskGroupList();
		loadSurveys(globals.gCurrentProject, undefined, false, false, undefined, false, undefined, undefined, false);			// Get surveys
		getReports(globals.gCurrentProject);	// Get notifications after reports as they are deondent on report names
	}

	/*
	 * Save a notification
	 */
	function saveNotification() {

		var url,
			notification,
			notificationString,
			target = $('#target').val();

		if(target === "email") {
			notification = saveEmail();
		} else if(target === "sms") {
			notification = saveSMS();
		} else if(target === "document") {
			notification = saveDocument();
		} else if(target === "webhook") {
			notification = saveWebhook();
		} else if(target === "escalate") {
			var nEmail = saveEmail();	// Save email and escalate detail settings
			notification = saveEscalate();
			notification.notifyDetails = Object.assign(nEmail.notifyDetails, notification.notifyDetails);
		} else if(target === "reference") {
			notification = saveReference();		// References give read only access - no email
		} else if(target === "interface") {
			notification = saveInterfaceNotification();
		} else if(target === "dhis2") {
			notification = saveDhis2();
		}

		if(!notification.error) {

			notification.bundle = $('#bundle').is(':checked');
			notification.trigger = $('#trigger').val();
			if(notification.trigger !== 'task_reminder' && notification.trigger !== 'periodic') {
				if(notification.bundle) {
					notification.bundle_ident = $('#bundle_survey').val();
				} else {
					notification.s_id = $('#survey').val();
				}
			} else {
				notification.p_id = $('#project_name').val();		// Project only saved if survey not set, as other wise survey identifies project and survey can move
			}

			notification.enabled = $('#nt_enabled').is(':checked');
			notification.filter = $('#not_filter').val();
			notification.name = $('#name').val();
			notification.alert_id = $('#alerts').val();

			if(notification.trigger === 'task_reminder') {
				var idx = $('#task_group').val();
				if(gTaskGroups.length > 0 && idx < gTaskGroups.length) {
					notification.tgId = gTaskGroups[idx].tg_id;
					notification.s_id = gTaskGroups[idx].source_s_id;
				}
				var periodCount = $('#r_period').val();
				notification.period = periodCount + ' ' + $('#period_list_sel').val();

				// Validate
				if(!periodCount || periodCount <= 0) {
					alert(localise.set["msg_pc"]);
					return(-1);
				}
				if(!notification.s_id) {
					alert(localise.set["msg_rs"]);
					return(-1);
				}
			} else if(notification.trigger === 'periodic') {
				notification.periodic_period = $('#periodic_period').val();
				notification.periodic_time = $('#periodic_time').val();
				notification.periodic_week_day = $('#periodic_week_day').val();
				notification.periodic_month_day = $('#periodic_month_day').val();
				if(notification.periodic_period === 'quarterly') {
					notification.periodic_month = $('#periodic_month_quarter').val();
				} else {
					notification.periodic_month = $('#periodic_month').val();
				}
				var repVal = $('#report').val();
				if(repVal === 'ops_summary') {
					notification.r_id = 0;
					if(!notification.notifyDetails) { notification.notifyDetails = {}; }
					notification.notifyDetails.report_type = 'ops_summary';
				} else {
					notification.r_id = repVal;
					if(notification.notifyDetails) { notification.notifyDetails.report_type = ''; }
				}

				/*
				 * Validate
				 */
				if(target !== "email") {
					alert(localise.set["msg_oet"]);
					return(-1);
				}
				if(notification.periodic_period === 'yearly' && (notification.periodic_month_day < 1 || notification.periodic_month_day > 31)) {
					alert(localise.set["msg_dms"]);
					return(-1);
				}
				if(notification.periodic_period === 'monthly' && (notification.periodic_month_day < 1 || notification.periodic_month_day > 31)) {
					alert(localise.set["msg_dms"]);
					return(-1);
				}
			
				/*
			} else if(notification.trigger === 'console_update') {
				var updateQuestion = $('#update_question').val();
				var updateValue = $('#update_value').val();
				var updateSurvey = $('#oversight_survey').val();

				// Validate
				if(!updateQuestion || updateQuestion.trim().length == 0) {
					alert(localise.set["n_nq"]);
					return(-1);
				}

				if(!updateValue || updateValue.trim().length == 0) {
					alert(localise.set["n_nv"]);
					return(-1);
				}

				notification.updateSurvey = updateSurvey;
				notification.updateQuestion = updateQuestion;
				notification.updateValue = updateValue;
				*/
			} else if(notification.trigger === 'server_calc') {
				let calculateQuestion = $('#sc_question').val();
				let calculateValue = $('#sc_value').val();

				// Validate
				if(!calculateQuestion || calculateQuestion.trim().length == 0 ||
					!calculateValue || calculateValue.trim().length == 0) {
					alert(localise.set["n_val"]);
					return(-1);
				}

				notification.updateQuestion = calculateQuestion;
				notification.updateValue = calculateValue;

			}

			if(window.gSelectedNotification !== -1) {
				notification.id = window.gSelectedNotification;
				url = "/surveyKPI/notifications/update";
			} else {
				url = "/surveyKPI/notifications/add";
			}
			url += "?tz=" + encodeURIComponent(globals.gTimezone);

			notificationString = JSON.stringify(notification);
			addHourglass();
			$.ajax({
				type: "POST",
				dataType: 'text',
				cache: false,
				async: true,
				url: url,
				data: { notification: notificationString },
				success: function(data, status) {
					removeHourglass();
					if(handleLogout(data)) {
						getNotifications(globals.gCurrentProject);
						window.bsModalHide('#addNotificationPopup');
						if(notification.target === "escalate" && notification.remote_user
								&& String(notification.remote_user).indexOf("_role:") === 0) {
							warnRoleNeedsMultipleAssignees(notification.bundle ? notification.bundle_ident : notification.s_id);
						}
					}
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();
					if(handleLogout(xhr.responseText)) {
						if (xhr.readyState == 0 || xhr.status == 0) {
							return;  // Not an error
						} else {
							alert(localise.set["msg_err_save"] + xhr.responseText);	// Alerts htmlencode text already
						}
					}
				}
			});

		} else {
			alert(notification.errorMsg);
		}
	}

	/*
	 * Load the existing notifications from the server
	 */
	function getNotifications(projectId) {

		if(projectId != -1) {
			var url="/surveyKPI/notifications/" + projectId + "?tz=" + encodeURIComponent(globals.gTimezone);
			addHourglass();
			$.ajax({
				url: url,
				dataType: 'json',
				cache: false,
				success: function(data) {
					removeHourglass();
					if(handleLogout(data)) {
						window.gNotifications = data;
						if (data) {
							updateNotificationList(data);
							const openFwdId = parseInt(new URLSearchParams(window.location.search).get("fwd_id"), 10);
							if (openFwdId) {
								const idx = data.findIndex(function(n) { return n.id === openFwdId; });
								if (idx >= 0) {
									edit_notification(true, idx, false);
									window.bsModalShow('#addNotificationPopup');
									history.replaceState(null, "", window.location.pathname);
								}
							}
						}
					}
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						console.log("Error: Failed to get list of notifications: " + err);
					}
				}
			});
		}
	}

	/*
	 * Load the existing reports from the server
	 */
	function getReports(projectId) {

		if(projectId != -1) {
			var url="/surveyKPI/reporting/reports?pId=" + projectId + "&tz=" + encodeURIComponent(globals.gTimezone);
			addHourglass();
			$.ajax({
				url: url,
				dataType: 'json',
				cache: false,
				success: function(data) {
					removeHourglass();
					if(handleLogout(data)) {
						window.gReports = data;
						getNotifications(globals.gCurrentProject);
						if (data) {
							updateReportList(data);
						}
					}
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						console.log("Error: Failed to get list of reports: " + err);
					}
				}
			});
		}
	}

	/*
	 * Delete a notification
	 */
	function delete_notification(id) {

		addHourglass();
		$.ajax({
			type: "DELETE",
			async: false,
			cache: false,
			url: "/surveyKPI/notifications/" + id,
			success: function(data, status) {
				removeHourglass();
				if(handleLogout(data)) {
					getNotifications(globals.gCurrentProject);
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr)) {
					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["msg_err_del"] + xhr.responseText);  // Alerts htmlencode text already
					}
				}
			}
		});
	}

	/*
	 * update the list of reports
	 */
	function updateReportList(data) {

		var $selector=$('.report_select'),
			i;

		$selector.empty();
		$selector.append(`<option value="ops_summary">${localise.set["ops_summary_report"] || "Operations Summary"}</option>`);
		if(data && data.length > 0) {
			for(i = 0; i < data.length; i++) {
				$selector.append(`<option value="${data[i].id}">${htmlEncode(data[i].name)}</option>`);
			}
		}
	}

	/*
	 * Update the notification list
	 */
	function updateNotificationList(data) {

		var $selector=$('#notification_list'),
			i,
			h = [],
			idx = -1,
			updateCurrentProject = true;

		h[++idx] = '<div class="table-responsive">';
		h[++idx] = '<table class="table table-striped">';

		h[++idx] = '<thead>';
		h[++idx] = '<tr>';

		h[++idx] = '<th scope="col" style="text-align: center;">';
		h[++idx] = localise.set["c_name"];
		h[++idx] = '</th>';

		h[++idx] = '<th scope="col" style="text-align: center;">';
		h[++idx] = localise.set["c_trigger"];
		h[++idx] = '</th>';

		h[++idx] = '<th scope="col" style="text-align: center;">';
		h[++idx] = localise.set["c_survey_tg"];
		h[++idx] = '</th>';

		h[++idx] = '<th scope="col" style="text-align: center;">';
		h[++idx] = localise.set["c_target"];
		h[++idx] = '</th>';

		h[++idx] = '<th scope="col" style="text-align: center;">';
		h[++idx] = localise.set["c_details"];
		h[++idx] = '</th>';

		h[++idx] = '<th scope="col" style="text-align: center;">';
		h[++idx] = localise.set["c_action"];
		h[++idx] = '</th>';

		h[++idx] = '</tr>';
		h[++idx] = '</thead>';

		h[++idx] = '<tbody>';
		for(i = 0; i < data.length; i++) {

			h[++idx] = '<tr';
			if(!data[i].enabled) {
				h[++idx] = ' class="disabled"';
			}
			h[++idx] = '>';

			// name
			var name = (data[i].name && data[i].name.trim().length > 0) ? data[i].name : i;
			h[++idx] = '<td style="text-align: center;">';
			h[++idx] = htmlEncode(name);
			h[++idx] = '</td>';

			// trigger
			let trigger;
			if(data[i].trigger === "server_calc") {
				trigger = localise.set["ed_s_calc"];
			} else {
				trigger = localise.set[data[i].trigger];
			}
			if(!trigger) {
				trigger = localise.set['c_' + data[i].trigger]
			}
			h[++idx] = '<td style="text-align: center;">';
			h[++idx] = trigger;
			h[++idx] = '</td>';

			// survey / task group
			h[++idx] = '<td style="text-align: center;">';
			if(data[i].trigger === "task_reminder") {
				h[++idx] = htmlEncode(data[i].tg_name);
			} else if(data[i].trigger === "periodic") {
				h[++idx] = getReportName(data[i].r_id);
			} else if(data[i].bundle) {
				h[++idx] = htmlEncode(data[i].bundle_name);
			} else {
				h[++idx] = htmlEncode(data[i].s_name);
			} 
			h[++idx] = '</td>';

			// target
			h[++idx] = '<td style="text-align: center;">';
			h[++idx] = localise.set["c_" + data[i].target];
			h[++idx] = '</td>';

			if(data[i].notifyDetails && !data[i].notifyDetails.emails) {
				data[i].notifyDetails.emails = [];
			}
			// details
			h[++idx] = '<td style="text-align: center; word-break: break-all;">';
			if(data[i].target === "email" && data[i].notifyDetails) {
				var notifyEmail = false;
				if((data[i].notifyDetails.emails.length > 0 && data[i].notifyDetails.emails[0].trim().length > 0)
						|| (data[i].notifyDetails.emailQuestionName && data[i].notifyDetails.emailQuestionName != "-1")
						|| (data[i].notifyDetails.emailMeta && data[i].notifyDetails.emailMeta.length > 0)
						|| data[i].notifyDetails.emailAssigned) {

					if(data[i].notifyDetails.emails && data[i].notifyDetails.emails.length > 0 && data[i].notifyDetails.emails[0].trim().length > 0) {
						h[++idx] = htmlEncode(data[i].notifyDetails.emails.join(","));
						notifyEmail = true;
					}
					if(data[i].notifyDetails.emailQuestionName && data[i].notifyDetails.emailQuestionName != "-1") {
						if(notifyEmail) {
							h[++idx] = ', '
						}
						h[++idx] = localise.set["msg_n1"];
						notifyEmail = true;
					}
					if(data[i].notifyDetails.emailMeta && data[i].notifyDetails.emailMeta.length > 0
						&& data[i].notifyDetails.emailMeta != "-1") {
						if(notifyEmail) {
							h[++idx] = ', '
						}
						h[++idx] = localise.set["msg_n2"];
						h[++idx] = ' ';
						h[++idx] = htmlEncode(data[i].notifyDetails.emailMeta);
						notifyEmail = true;
					}
					if(data[i].notifyDetails.emailAssigned) {
						if(notifyEmail) {
							h[++idx] = ', '
						}
						h[++idx] = localise.set["t_eas"];
						notifyEmail = true;
					}
				}
			} else if(data[i].target === "sms" && data[i].notifyDetails) {
				if((data[i].notifyDetails.emails.length > 0 && data[i].notifyDetails.emails[0].trim().length > 0) ||
					(data[i].notifyDetails.emailQuestionName && data[i].notifyDetails.emailQuestionName != "-1")) {
					h[++idx] = localise.set["msg_sms_n1"];
					h[++idx] = ' ';
					h[++idx] = htmlEncode(data[i].notifyDetails.emails.join(","));
					if(data[i].notifyDetails.emailQuestionName && data[i].notifyDetails.emailQuestionName != "-1") {
						if(data[i].notifyDetails.emails.length > 0 && data[i].notifyDetails.emails[0].trim().length > 0) {
							h[++idx] = ', '
						}
						h[++idx] = localise.set["msg_sms_n2"];
					}
				}
			} else if(data[i].target === "webhook" && data[i].notifyDetails) {
				h[++idx] = htmlEncode(data[i].notifyDetails.callback_url);
			} else if(data[i].target === "interface" && data[i].notifyDetails) {
				var ifNd = data[i].notifyDetails;
				if(ifNd.if_type === 'wfp_gateway') {
					h[++idx] = htmlEncode(localise.set["u_wfp_gateway"] + ': ' + (ifNd.if_target_agency || ''));
				} else {
					h[++idx] = htmlEncode(ifNd.if_resource || '');
					if(ifNd.if_operation) {
						h[++idx] = ' (' + htmlEncode(ifNd.if_operation) + ')';
					}
				}
			} else if(data[i].target === "escalate"){
				var msg = '';
				if(data[i].trigger === 'cm_alert') {
					msg = localise.set["n_aa"];
					msg = msg.replace('%s1', data[i].alert_name);
					msg = msg + ' ';

				}
				msg = msg + localise.set["n_as"];
				var caseName = (data[i].notifyDetails.survey_case_name) || data[i].notifyDetails.survey_case || '';
				var assigneeName = (data[i].remote_user_name != null ? data[i].remote_user_name : data[i].remote_user) || '';
				msg = msg.replace("%s1", caseName);
				msg = msg.replace("%s2", assigneeName);
				h[++idx] = htmlEncode(msg);
			} else if(data[i].target === "reference"){
				var rMsg = '';
				if(data[i].trigger === 'cm_alert') {
					rMsg = localise.set["n_aa"];
					rMsg = rMsg.replace('%s1', data[i].alert_name);
					rMsg = rMsg + ' ';
				}
				rMsg = rMsg + localise.set["n_ar"];
				var rCaseName = (data[i].notifyDetails.survey_case_name) || data[i].notifyDetails.survey_case || '';
				var rAssigneeName = (data[i].remote_user_name != null ? data[i].remote_user_name : data[i].remote_user) || '';
				rMsg = rMsg.replace("%s1", rCaseName);
				rMsg = rMsg.replace("%s2", rAssigneeName);
				h[++idx] = htmlEncode(rMsg);
			}
			h[++idx] = '</td>';

			// actions
			h[++idx] = '<td style="text-align: center;">';
			h[++idx] = '<div class="d-flex">';

			h[++idx] = '<button type="button" data-idx="';
			h[++idx] = i;
			h[++idx] = '" class="btn btn-danger btn-sm rm_not me-2">';
			h[++idx] = '<i class="fas fa-trash-alt"></i></button>';

			h[++idx] = '<button type="button" data-idx="';
			h[++idx] = i;
			h[++idx] = '" class="btn btn-info btn-sm edit_not">';
			h[++idx] = '<i class="fa fa-edit"></i></button>';

			h[++idx] = '</div>';
			h[++idx] = '</td>';
			// end actions

			h[++idx] = '</tr>';
		}
		h[++idx] = '</tbody>';
		h[++idx] = '</table>';
		h[++idx] = '</div>';

		$selector.empty().append(h.join(''));

		$(".rm_not", $selector).click(function(){
			var idx = $(this).data("idx");
			if(window.gNotifications.length > 0 && idx < window.gNotifications.length) {
				if (confirm(localise.set["msg_del_not"] + ' ' + window.gNotifications[idx].name)) {
					delete_notification(window.gNotifications[idx].id);
				}
			}
		});

		$(".edit_not", $selector).click(function(){
			var idx = $(this).data("idx");
			checkLoggedIn(function(){
				edit_notification(true, idx, false);
				window.bsModalShow('#addNotificationPopup');
			});
		});

	}

	function getReportName(rId) {
		if(window.gReports) {
			for(var i = 0; i < window.gReports.length; i++) {
				if(window.gReports[i].id == rId) {
					return window.gReports[i].name;
				}
			}
		}
	}
