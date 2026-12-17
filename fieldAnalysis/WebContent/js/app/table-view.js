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
 * Show an entire survey in a table
 */
import "tablesorter";
import { getDisplayDescription, addAnchors } from "commonReportFunctions";
import { generateTable, generateUserTable } from "./table-functions";
import globals from "globals";
import { addCacheBuster, addHourglass, cleanFileName, downloadFile, downloadPdf, formatConversation, handleLogout, htmlEncode, populateLanguageSelect, populatePdfSelect, removeHourglass } from "common";
import { toggleBadURL, openModal, closeModal, deleteSurveyDataURL } from "./script";
import { refreshAnalysisData, setSurveyViewSurveys } from "./survey_control";
import { getUserData, processSurveyData } from "data";
import localise from "localise";

var gSelectedTemplate,          // Survey ident of the current template
	gEditUrl,
	gInstanceId,
	gExpandPkey,
	gExpandView,
	gExpandIdx,
	gExportUrl,
	gMedia,
	gDataLength,
	MAX_EXPORT_MEDIA = 500,
	MAX_EXPORT = 10000,
	gArchiveSurveyId;

export function setTableSurvey(view) {

	var $selHead = $('#p' + view.pId).find('.phead'),
		$selMain = $('#table_panel' + view.pId),
		$selFoot = $('#p' + view.pId).find('.pfoot'),
		$tabSelect,
		sMeta = globals.gSelector.getSurvey(view.sId),
		topForm = undefined,
		currentForm = undefined,
		idx,
		i,
		formIdx,
		data = view.results;

	$selHead.empty();
	$selMain.empty();

	if(!data || !sMeta) {
		return;
	}

	/*
	 * Get the top table so it can be automatically selected
	 */
	if(view.fId) {
		topForm = view.fId;
	} else {
		$.each(sMeta.forms, function(j, item) {
			if(item.p_id == 0) {
				topForm = item.f_id;
			}
		});
	}

	/*
	 * Add table selector buttons
	 */
	$selHead.append('<form><div id="table_select' + view.pId + '"></div></form>');
	$tabSelect = $('#table_select' + view.pId);
	i = -1;
	currentForm = undefined;
	var btns = [];
	for(idx = 0; idx < data.length; idx++) {
		btns[++i] = '<div class="form-check">';
		btns[++i] = '<input class="form-check-input" type="radio" id="radio' + view.pId + '_' + idx +
				'" name="radio" value="' + idx + '"';
		if(data[idx].fId === topForm) {
			btns[++i] = ' checked="checked"';
			currentForm = idx;
		}
		btns[++i] = '><label class="form-check-label" for="radio'+ view.pId + '_' + idx + '">' +
				htmlEncode(data[idx].formName) + '</label>';
		btns[++i] = '</div>';
	}
	$tabSelect.append(btns.join(''));
	
	function addChangeFunction (ident) {
		$tabSelect.find('input').change(function() {
			formIdx = $tabSelect.find('input:checked').val();
			showTable(formIdx, view, data[formIdx], data[formIdx].fId, ident);
		});
	}
	addChangeFunction(sMeta.survey_ident);

	if(typeof currentForm != "undefined") {
		// note: the current table may not have been loaded yet if the panels were re-loaded while data
		// was still being retrieved
		showTable(currentForm, view, data[currentForm], data[currentForm].fId, sMeta.survey_ident);
	}

	/*
	 * Enable the dialog to create a PDF of an instance or edit in WebForms
	 */
	$('input[name="instance_action"]').off('change').on('change', function () {
		$('#download_options_div').toggleClass('d-none', !$('#action_pdf').is(':checked'));
	});

	$('#instance_go_btn').off().click(function () {
		if ($('#action_pdf').is(':checked')) {
			downloadPdfFromPopup();
		} else if ($('#action_edit').is(':checked')) {
			window.location.href = gEditUrl;
		} else if ($('#action_expand').is(':checked')) {
			closeModal('instance_functions_popup');
			showExpandedRecord();
		} else {
			closeModal('instance_functions_popup');
		}
	});

	$selFoot.find('.tDelete').off().click(function() {
		eraseCheck(view.sId, "delete", function() {
			deleteAllTables(view.sId);
		});
	});

    $selFoot.find('.tRestore').off().click(function() {
		eraseCheck(view.sId, "restore", function() {
			if(restoreAllTables(view.sId, view.sName)) {
				alert(localise.set["msg_restore_started"]);
			}
		});
    });

	$selFoot.find('.tArchive').off().click(function() {
		if(confirm(localise.set["msg_archive_data"])) {
			gArchiveSurveyId = view.sId;
			$('#archive_data_alert').hide();
			openModal('archive_data_popup');
		}
	});

	// Wire archive submit button
	$('#archive_data_submit').off().click(function() {
		archiveCount(gArchiveSurveyId);
	});

	// Wire load_data import button
	$('#load_data_import').off().click(function() {
		var importSource = $("input[name='import_source']:checked").val();
        var fileSelect = $("#file_select").val();
        var form = $('#form_select option:selected').val();
        if(importSource === "file" && (!fileSelect || fileSelect.length === 0)) {
        	alert(localise.set["msg_val_file"]);
        } else if(importSource === "form" && form < 1) {
	        alert(localise.set["msg_pss"]);
        } else {
	        importData();
        }
	});

	// Wire export_data submit button
	$('#export_data_alert').hide().removeClass('alert-danger').addClass('alert-success').html("");
	$('#export_data_submit').off().click(function() {
		exportData();
	});

	$selFoot.find('.tExport').off().click(function() {
		setupExportDialog(view, false);
	});

    $selFoot.find('.tExportMedia').off().click(function() {
		setupExportDialog(view, true);
    });

	$selFoot.find('.tImport').off().click(function() {

		if(globals.gSelector.surveys[view.sId].task_file) {
			document.forms.namedItem("loadtasks").reset();
			importSourceChanged("file");

			$('#survey_to_update').val(view.sId);
            $('#survey_to_update_name').text(view.sName);

            $('#load_tasks_alert').hide();
            $('#clear_existing_alert').hide();

			// Set the survey selector
			var surveyList = globals.gSelector.getSurveyList();
			if(!surveyList) {	// Surveys have not yet been retrieved
				var url = "/surveyKPI/surveys?blocked=true";

				if(typeof url !== "undefined") {
					$.ajax({
						url: url,
						cache: false,
						dataType: 'json',
						success: function(data) {
							if(handleLogout(data)) {
								setSurveyViewSurveys(data, "-1", '#form_select');
							}
						},
						error: function(xhr, textStatus, err) {
							if(handleLogout(xhr.responseText)) {
								if (xhr.readyState == 0 || xhr.status == 0) {
									return;  // Not an error
								} else {
									$('#status_msg_msg').empty().text("Error: Failed to get a list of surveys");
									bootstrap.Modal.getOrCreateInstance(document.getElementById('status_msg')).show();
								}
							}
						}
					});
				}
			} else {
				$('#form_select option:selected').val("-1");    // No form selected
			}

            openModal('load_data_popup');

		} else {
            alert(localise.set["a_ni"]);
		}
	});

	$('#clear_existing').change(function(){
		var isset = $("#clear_existing:checked").val();
		if(isset) {
			$('#clear_existing_alert').show();
		} else {
			$('#clear_existing_alert').hide();
		}
	});

	$('.import_source').change(function(){
		importSourceChanged($(this).val());
	});

}

function importSourceChanged(source) {

	$('.import_form,.import_file').hide();
	if(source === "form") {
		$('.import_form').show();
	} else {
		$('.import_file').show();
	}
}

export function setUserTableSurvey(view) {

	var $selHead = $('#p' + view.pId).find('.phead'),
		$selMain = $('#table_panel' + view.pId),
		$selFoot = $('#p' + view.pId).find('.pfoot'),
		$tabSelect,
		idx,
		i,
		data = view.results;

	$selHead.empty();
	$selMain.empty();



	showUserTable(view);

	/*
	 * Enable the dialog to create a PDF of an instance or edit in WebForms
	 */

}

/*
 * Setup the export dialog
 */
function setupExportDialog(view, media) {

	gExportUrl = "/surveyKPI/surveyexchange/" + view.sId + "/" + cleanFileName(view.sName);
	gMedia = media;
	gDataLength = (view.results && view.results[0] && view.results[0].features) ? view.results[0].features.length : 0;

	validateExport();

	$('#exp_s_name').text(view.sName);
	openModal('export_data_popup');
	$('#exp_start_record,#exp_end_record').keyup(function() {validateExport()});
}

/*
 * Ensure the export data is within bounds
 */
function validateExport() {

	var maxLength = gMedia ? MAX_EXPORT_MEDIA : MAX_EXPORT;
	var msg = localise.set[gMedia ? "a_exp_media_msg" : "a_exp_msg"] + " " + localise.set["a_exp_msg2"];
	var valid = false;
	var startRec = $('#exp_start_record').val();
	var endRec = $('#exp_end_record').val();
	var length;

	if(typeof endRec === "undefined" || endRec === "") {
		endRec = gDataLength;
	}
	if(typeof startRec === "undefined" || startRec === "") {
		startRec = 0;
	} else {
	}

	length = endRec - startRec;

	if(length > maxLength) {
		msg = msg.replace("%s1", maxLength);
		msg = msg.replace("%s2", length);
		$('#export_data_alert').show().removeClass('alert-success').addClass('alert-danger').html(msg);
	} else if(length < 0) {
		$('#export_data_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["a_exp_start"]);
	} else {
		$('#export_data_alert').hide().removeClass('alert-danger').addClass('alert-success').html("");
		valid = true;
	}
	return valid;
}
/*
 * Export data
 */
function exportData() {
	if(validateExport()) {

		var startRec = $('#exp_start_record').val();
		var endRec = $('#exp_end_record').val();
		var url = gExportUrl;
		var hasParam = false;

		if(gMedia) {
			url += "?media=true";
			hasParam = true;
		}
		if(startRec && startRec !== "") {
			url += (hasParam ? "&" : "?") + "start=" + startRec;
			hasParam = true;
		}
		if(endRec && endRec !== "") {
			url += (hasParam ? "&" : "?") + "end=" + endRec;
			hasParam = true;
		}
		downloadFile(url);
		closeModal('export_data_popup');
	}
}

function getRecordNumber($element) {

}

/*
 * Import data
 */
function importData() {
	var url = "/surveyKPI/assignments/load";
	var f = document.forms.namedItem("loadtasks");
	var formData = new FormData(f);
	
	$('#load_tasks_alert').hide();
	addHourglass();
	$.ajax({
		  type: "POST",
		  data: formData,
		  cache: false,
          contentType: false,
          dataType: "json",
          processData:false,
		  url: url,
		  success: function(data, status) {
			  removeHourglass();
			  if(handleLogout(data)) {
				  var idx = -1,
					  h = [],
					  i;

				  if (!data || data.length === 0) {
					  closeModal('load_data_popup');
				  } else {
					  for (i = 0; i < data.length; i++) {
						  h[++idx] = '<ul>';
						  h[++idx] = '<li>';
						  h[++idx] = htmlEncode(data[i]);	// Messages can include values from the imported file
						  h[++idx] = '</li>';
						  h[++idx] = '</ul>';
					  }
					  $('#load_tasks_alert').show().removeClass('alert-danger').addClass('alert-success').html(h.join(''));
				  }

				  refreshAnalysisData();
			  }
		  },
		  error: function(xhr, textStatus, err) {
			  removeHourglass();
			  if(handleLogout(xhr.responseText)) {
				  var msg = htmlEncode(xhr.responseText);
				  if (msg && msg === "only csv") {
					  msg = localise.set["t_efnl"] + " " + localise.set["msg_csv"];
				  } else {
					  msg = localise.set["t_efnl"] + " " + htmlEncode(xhr.responseText);
				  }

				  $('#load_tasks_alert').show().removeClass('alert-success').addClass('alert-danger').html(msg);
			  }
		  }
	});
}

/*
 * Check the user can delete or restore the data before asking them to confirm
 */
function eraseCheck(sId, action, callback) {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/surveyResults/" + sId + "/erasecheck?action=" + encodeURIComponent(action),
		cache: false,
		dataType: 'text',
		success: function (msg) {
			removeHourglass();
			if(handleLogout(msg)) {
				if(msg && msg.length > 0) {
					alert(msg);
				} else {
					callback();
				}
			}
		},
		error: function (xhr, textStatus, err) {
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
}

function deleteAllTables(sId) {

	// Get the groups
	addHourglass();
    $.ajax({
        url: "/surveyKPI/surveyResults/" + sId + "/groups",
        cache: false,
        dataType: 'json',
        success: function (response) {
            removeHourglass();

			if(handleLogout(response)) {
				if(response.length > 1) {
					var surveyList = "";
					for(var i = 0; i < response.length; i++) {
						if(sId != response[i].sId) {
							if (surveyList.length > 0) {
								surveyList += ", ";
							}
							surveyList += response[i].surveyName;
						}
					}
					var decisionGroups = confirm(localise.set["msg_del_groups"] + " " + surveyList);
					if(decisionGroups == false) {
						return;
					}
				}
				var decision = confirm(localise.set["msg_del_data"]);
				if (decision === true) {
					var msg2 = localise.set["msg_del_data2"];
					var decision2 = confirm(msg2);
					if (decision2 === true) {
						addHourglass();
						$.ajax({
							type: 'Delete',
							url: deleteSurveyDataURL(sId),
							cache: false,
							success: function (response) {
								removeHourglass();
								if(handleLogout(response)) {
									if(response.length > 0) {
										alert(response);
									}
									refreshAnalysisData();
								}
							},
							error: function (xhr, textStatus, err) {
								removeHourglass();
								if(handleLogout(xhr.responseText)) {
									if (xhr.readyState == 0 || xhr.status == 0) {
										return;  // Not an error
									} else {
										console.log(xhr);
										alert(localise.set["msg_err_del"] + " " + err);
									}
								}
							}
						});
					}
				}
            }
        },
        error: function (xhr, textStatus, err) {
            removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					console.log(xhr);
					alert(localise.set["error"] + " " + err);
				}
			}
        }
    });

}

function restoreAllTables(sId, sName) {
    var started = false;
	var msg = localise.set["msg_res_data"];
    var decision = confirm(msg);
    if (decision == true) {
        var msg2 = localise.set["msg_del_data2"];
        var decision2 = confirm(msg2);
        if(decision2 == true) {

			var reportObj = {
				report_name: 'restore_' + sName,
				report_type: 'restore',
				pId: globals.gCurrentProject,
				params: {
					sId: sId
				}
			}

			var tzString = globals.gTimezone ? "?tz=" + encodeURIComponent(globals.gTimezone) : "";

			started = true;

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
						setTimeout(refreshAnalysisData, 5000);
					}
				}, error: function(xhr, textStatus, err) {
					removeHourglass();
					if(handleLogout(xhr.responseText)) {
						if (xhr.readyState == 0 || xhr.status == 0) {
							return;  // Not an error
						} else {
							alert(localise.set["msg_err_save"] + " " + htmlEncode(xhr.responseText));
							started = false;
						}
					}
				}
			});
        }
	}
	return started;
}

/*
 * Check how many records are to be archived
 * Then, if the user confirms, start the archive
 */
function archiveCount(sId) {

	var before = $('#archive_before_date').val();
	if(before === '') {
		$('#archive_data_alert').show().removeClass('alert-success').addClass('alert-danger').text(localise.set["msg_archive_before"]);
		return;
	}
	addHourglass();
	$.ajax({
		url: "/surveyKPI/surveyResults/" + sId + "/archivecount?beforeDate=" + before + "&tz=" + encodeURIComponent(globals.gTimezone),
		dataType: 'json',
		cache: false,
		success: function (response) {
			removeHourglass();
			if(handleLogout(response)) {
				var archiveSurveyId = sId;
				if (response.count > 0) {
					var msg = localise.set["msg_archive"];
					msg = msg.replace("%s1", response.count);
					msg = msg.replace("%s2", before);
					msg = msg.replace("%s3", response.surveys.join(","));
					if (confirm(msg)) {
						archiveAllTables(archiveSurveyId);
					}
				} else {
					$('#archive_data_alert').show().removeClass('alert-success').addClass('alert-danger').text(localise.set["msg_archive_none"]);
				}
				setTimeout(refreshAnalysisData, 5000);
			}
		},
		error: function (xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					$('#archive_data_alert').show().removeClass('alert-success').addClass('alert-danger').text(xhr.responseText);
				} else {
					$('#archive_data_alert').show().removeClass('alert-success').addClass('alert-danger').text(xhr.responseText);
				}
			}
		}
	});

}

function archiveAllTables(sId) {

	var before = $('#archive_before_date').val();

	addHourglass();
	$.ajax({
		url: "/surveyKPI/surveyResults/" + sId + "/archive?beforeDate=" + before + "&tz=" + encodeURIComponent(globals.gTimezone),
		dataType: 'json',
		cache: false,
		success: function (response) {
			removeHourglass();
			if(handleLogout(response)) {
				if (response.count > 0) {
					$('#archive_data_alert').show().removeClass('alert-danger').addClass('alert-success').text(response.msg);
				} else {
					$('#archive_data_alert').show().removeClass('alert-success').addClass('alert-danger').text(localise.set["msg_archive_none"]);
				}
			}
		},
		error: function (xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if (xhr.readyState == 0 || xhr.status == 0) {
					$('#archive_data_alert').show().removeClass('alert-danger').addClass('alert-success').text(localise.set["msg_archive_done"]);
				} else {
					$('#archive_data_alert').show().removeClass('alert-success').addClass('alert-danger').text(xhr.responseText);
				}
			}
		}
	});

}

function showTable(tableIdx, view, tableItems, fId, survey_ident) {

	var elemMain = 'table_panel' + view.pId,
		$selMain = $('#'+ elemMain);
	
	$selMain.empty();
	view.fId = fId;
	view.tableIdx = tableIdx;
	view.surveyIdent = survey_ident;
	view.tableItems = tableItems;

	if(view.dirty) {
		view.dirty = false;
		view.currentFormId = fId;
		refreshAnalysisData();
		return;
	}
	
	if(tableItems && tableItems.features && tableItems.features.length > 0) {
		generateTable(elemMain, tableItems, "", survey_ident, view.sId);
		if (view.tShowMeta === false) { $selMain.find('.dt-table').addClass('hide-meta'); }
		if (view.tWrapText === false) { $selMain.find('.dt-table').addClass('no-wrap-text'); }
		addRightClickToTable($selMain, view.sId, view);
		$selMain.find('table').tablesorter({ theme : 'dark' });
		addMoreLessButtons($selMain, view, fId, tableItems);
	} else {
        if(tableItems && typeof tableItems.message !== "undefined" && tableItems.message !== null && tableItems.message.trim().length > 0) {
            $selMain.text(tableItems.message);
        } else if(tableItems && typeof tableItems.totals !== "undefined" && tableItems.totals.total_count > 0) {
            $selMain.html(localise.set["an_nmd"]);
        } else {
            $selMain.html(localise.set["an_nd"]);
        }
	}
}

function showUserTable(view) {

	var elemMain = 'table_panel' + view.pId,
		$selMain = $('#'+ elemMain),
		tableItems = view.results[0];

	$selMain.empty();

	if(tableItems && tableItems.features && tableItems.features.length > 0) {
		generateUserTable(elemMain, tableItems, view.user_ident, view.uId, view.subject_type);
		addRightClickToTable($selMain, view.sId, view);
		$selMain.find('table').tablesorter({ theme : 'dark' });
		addMoreLessUserButtons($selMain, view);
	} else {
		if(tableItems && typeof tableItems.message !== "undefined" && tableItems.message.trim().length > 0) {
			$selMain.text(tableItems.message);
		} else if(tableItems && typeof tableItems.totals !== "undefined" && tableItems.totals.total_count > 0) {
			$selMain.html(localise.set["an_nmd"]);
		} else {
			$selMain.html(localise.set["an_nd"]);
		}
	}
}

function addMoreLessButtons($elem, tView, fId, tItems) {
	$elem.find('.get_less').click(function() {
		tView.tableCount = 1;
		var currentStart = tView.start_recs[fId].pop();
		var newStart = tView.start_recs[fId].pop();
		processSurveyData(fId, tView.sId, tView, tItems.survey, true, newStart);
	});
	$elem.find('.get_more').click(function() {
		tView.tableCount = 1;
		processSurveyData(fId, tView.sId, tView, tItems.survey, true, parseInt($(this).val()));
	});
	$elem.find('.get_less_dis, .get_more_dis').prop('disabled', true);
}

function addMoreLessUserButtons($elem, view) {
	$elem.find('.get_less').click(function() {
		var currentStart = view.start_recs[0].pop();
		var newStart = view.start_recs[0].pop();
		getUserData(view, newStart);
	});
	$elem.find('.get_more').click(function() {
		getUserData(view, parseInt($(this).val()));
	});
	$elem.find('.get_less_dis, .get_more_dis').prop('disabled', true);
}

/*
 * Called to display a table with question data
 */
export function setTableQuestion(view) {
	
	var $selHead = $('#p' + view.pId).find('.phead'),
		elemMain = 'table_panel' + view.pId,
		$selMain = $('#' + elemMain),
		$selFoot = $('#p' + view.pId).find('.pfoot'),
		disp_desc,
		data;

	$selHead.empty();
	$selMain.empty();

	if(view.results) {
		data = view.results[0];
		disp_desc = getDisplayDescription(data.fn, "graph", data.survey, data.question, data.group, undefined, 
				data.qtype, data.date_question,
				data.start, data.end, data.interval, data.units, data.filter);
		data.caption = disp_desc;
	}

	
	/*
	 * Get all the features for all the items in this form, 
	 */ 
	if(data) {
		generateTable(elemMain, data, disp_desc, undefined, 0, true);	// Question data has no record key
		addRightClickToTable($selMain, view.sId);
	} else {
		$selHead.html(localise.set["an_nd"]);
	}

	$selFoot.find('.tExport,.tExportMedia').hide();		// Export of table level data from question view no longer supported
	$selFoot.find('.tImport').hide();
	$selFoot.find('.tDelete').hide();
    $selFoot.find('.tRestore').hide();
	$selFoot.find('.tArchive').hide();
	
}

function getTablePanel() {
	for (var i = 0; i < globals.gSelector.getViews().length; i++) {
		if (globals.gSelector.getViews()[i].title == "Table"){
			return globals.gSelector.getViews()[i];
		}
	}
	return {};
}

/*
 * Toggle the setting of the _bad attribute for the passed in data record
 */
function toggleBad($elem, fId, pKey, value, sId, theView) {
	
	var toValue,
		toBeBad;
	
	if(value == "f" || value == "No") {
		toBeBad = "true";
		toValue = "Yes";
	} else {
		toBeBad = "false";
		toValue = "No";
	}
	
	var reason = prompt(localise.set["msg_reason"],"");
	
	$.ajax({
		  type: "POST",
		  dataType: 'text',
		  cache: false,
		  contentType: "application/x-www-form-urlencoded",
		  data: { value: toBeBad, sId: sId, reason: reason},
		  url: toggleBadURL(fId, pKey),
		  success: function(data, status) {
			  if(handleLogout(data)) {
				  $elem.text(toValue);
				  $elem.next().text(reason);
				  $elem.toggleClass('bad_r').toggleClass('good_r');
				  refreshAnalysisData();
			  }
		  }, error: function(data, status) {
			  if(handleLogout(data.responseText)) {
				  alert(data.responseText);
			  }
			  //alert("Error: Failed to update record"); 
		  }
	});
	
}

/*
 * Add a right click function to all anchors beneath the passed in element that will add the media item to the report
 * Also add a function to toggle the "bad" status of a record
 */
function addRightClickToTable($elem, sId, view) {
	
	function toggleBadFn(survey, theView) {
		$elem.find('.bad_r, .good_r').off().bind("contextmenu", function(e) {
			var $this = $(this);
			var pkey = $this.attr("pkey");
			var fId = $this.closest('table').attr("form");
			var value = $this.text();
			toggleBad($this, fId, pkey, value, survey, theView);
			return false;
		});
	}
	
	function tableEditFn(survey, theView) {
		
		$elem.find('.menu_button').off().click(function(e) {
			var $this = $(this);
			var pkey = $this.data("pkey");
			var survey_ident = $this.data("ident");	
			var isBad = $this.parent().parent().find('.bad_r').length !== 0;
			var isReplaced = $this.parent().parent().find('.bad_replaced').length !== 0;
			var sId =  $this.data("id");	
			var instanceid = $this.data("instanceid");

			populateLanguageSelect(sId, $('#download_language'));
			populatePdfSelect(sId, $('#select_pdf'));

			gSelectedTemplate = survey_ident;
			gInstanceId = instanceid;
			gExpandPkey = pkey;
			gExpandView = view;

			// Reset radio state each time modal opens
			$('#action_edit, #action_pdf, #action_expand').prop('checked', false);
			$('#download_options_div').addClass('d-none');

			if((isBad && isReplaced) || (!globals.gIsAnalyst && !globals.gIsManage)) {
				$('#action_edit').prop('disabled', true);
				$('#download_edit').addClass('disabled');
			} else {
				$('#action_edit').prop('disabled', false);
				$('#download_edit').removeClass('disabled');
				var url;
				if(view.subject_type === "survey" || view.subject_type === "user") {
					// Address the record by its non-guessable instanceid, never by prikey
					url ="/app/myWork/webForm/" + survey_ident + "?datakey=instanceid&datakeyvalue=" + instanceid;
				}
				url += addCacheBuster(url);
				gEditUrl = url;
			}

			openModal('instance_functions_popup');
			
			return false;
		});
		
	}
	
	/*
	 * Clicking a conversation expands its record
	 */
	$elem.find('.conv-open').off().on('click keydown', function (e) {
		if(e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') {
			return;
		}
		e.preventDefault();
		gExpandPkey = $(this).data("pkey");
		gExpandView = view;
		showExpandedRecord();
	});

	toggleBadFn(sId, view);
	tableEditFn(sId, view);
}
function showExpandedRecord() {
	var data = gExpandView && gExpandView.tableItems;
	if (!data || !data.features || data.features.length === 0) return;

	var features = data.features;
	gExpandIdx = 0;
	for (var i = 0; i < features.length; i++) {
		if (String(features[i].properties.prikeys[0]) === String(gExpandPkey)) {
			gExpandIdx = i;
			break;
		}
	}
	renderExpandedRecord();
}

function renderExpandedRecord() {
	var elemMain = 'table_panel' + gExpandView.pId;
	var $selMain = $('#' + elemMain);
	var data = gExpandView.tableItems;
	var features = data.features;
	var cols = data.cols;
	var types = data.types;
	var props = features[gExpandIdx].properties;
	var total = features.length;
	var current = gExpandIdx + 1;

	var h = [];
	h.push('<div class="dt-expand-panel">');
	h.push('<div class="dt-expand-toolbar">');
	h.push('<button class="btn btn-sm btn-outline-secondary dt-expand-back"><i class="fa fa-table"></i> ' + (localise.set["c_table"] || "Table") + '</button>');
	h.push('<span class="dt-expand-pos">' + current + ' / ' + total + '</span>');
	h.push('<div class="dt-expand-nav-btns">');
	h.push('<button class="btn btn-sm btn-outline-secondary dt-expand-prev"' + (gExpandIdx === 0 ? ' disabled' : '') + '><i class="fa fa-angle-left"></i></button>');
	h.push('<button class="btn btn-sm btn-outline-secondary dt-expand-next"' + (gExpandIdx >= total - 1 ? ' disabled' : '') + '><i class="fa fa-angle-right"></i></button>');
	h.push('</div></div>');
	h.push('<div class="dt-expand-scroll"><table class="dt-expand-table"><tbody>');
	h.push('<tr><td class="dt-expand-label">Record</td><td class="dt-expand-value">' + htmlEncode(String(props.prikeys[0])) + '</td></tr>');

	for (var k = 0; k < cols.length; k++) {
		var key = cols[k];
		var type = types[k];
		if (key === "_instanceid" || key === "instanceid" || key === "_task_key" ||
				key === "_task_replace" || key === "prikey" || key === "_modified") continue;

		var label = key;
		if (label.indexOf('_') === 0) {
			if (label === "_device")     label = localise.set["c_device"] || label;
			else if (label === "_bad")   label = localise.set["a_mb"] || label;
			else if (label === "_bad_reason") label = localise.set["c_reason"] || label;
			else label = localise.set[label] || label;
		}
		if (type === "dateTime") label += ' (' + (localise.set["c_lt"] || "local time") + ')';

		var rawVal = props[key];
		var val = htmlEncode(rawVal);
		var rowClass = '';
		if (key === "_bad") {
			val = (rawVal === "f") ? "No" : "Yes";
			rowClass = (rawVal === "f") ? ' class="expand-good"' : ' class="expand-bad"';
		} else if (key === "_complete") {
			val = (rawVal === "f") ? "No" : "Yes";
		} else if (key === "_bad_reason" && rawVal && String(rawVal).indexOf("Replaced by") === 0) {
			rowClass = ' class="expand-replaced"';
		}
		if (type === "conversation") {
			val = formatConversation(rawVal, false, 'full');
		} else {
			val = addAnchors(val, true).join(',');
		}

		h.push('<tr' + rowClass + '><td class="dt-expand-label">' + htmlEncode(label) + '</td><td class="dt-expand-value">' + val + '</td></tr>');
	}

	h.push('</tbody></table></div></div>');
	$selMain.html(h.join(''));

	$selMain.find('.dt-expand-back').off().click(function () {
		showTable(gExpandView.tableIdx, gExpandView, gExpandView.tableItems, gExpandView.fId, gExpandView.surveyIdent);
	});
	$selMain.find('.dt-expand-prev').off().click(function () {
		if (gExpandIdx > 0) { gExpandIdx--; renderExpandedRecord(); }
	});
	$selMain.find('.dt-expand-next').off().click(function () {
		if (gExpandIdx < features.length - 1) { gExpandIdx++; renderExpandedRecord(); }
	});
}

function downloadPdfFromPopup() {

	var docURL,
		language,
		pdf_template,
		orientation,
		include_references,
		launched_only

	language = $('#download_language option:selected').val();
	pdf_template = $('#select_pdf').val();
	orientation = $("input[name='orientation']:checked", "#instance_functions_popup").val();
	include_references = $("#include_references", "#instance_functions_popup").prop('checked');
	launched_only = $("#launched_only", "#instance_functions_popup").prop('checked');

	downloadPdf(language, orientation, include_references, launched_only, gSelectedTemplate, gInstanceId, pdf_template);
	
	//window.location.href = docURL;
	closeModal('instance_functions_popup');
}
