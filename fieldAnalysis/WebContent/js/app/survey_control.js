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
 * This file manages the selection of data sources
 */

import { surveyList, getQuestionInfo } from "./script";
import { addDatePickList, addFormPickList, addGeomPickList, addHourglass, getLanguageList, getQuestionList, getViewLanguages, handleLogout, htmlEncode, removeHourglass, saveCurrentProject, setSurveyViewLanguages, setSurveyViewQuestions } from "common";
import globals from "globals";
import localise from "localise";
import { getGroupMeta, getQuestionMeta, getResults, getSurveyDataSE, getSurveyMetaSE, getUserData, getUserLocationsData } from "data";

var gSurveyControlView;	// Store the temporary state of the view

$(document).ready(function() {
	
	// Add change event on panel type
	$('#settings_type').change(function() {
 	 	typeChangeEvent($('#settings_type option:selected').val());
 	 });
	
	// Add change event on survey select
	$('#settings_survey').change(function() {
 	 	surveyChangeEvent($('#settings_survey option:selected').val());
 	 });
	
	// Add change function on language select
	$('#settings_language').change(function() {	
 	 	languageChangeEvent();
 	 });

	// Add change function on language select
	$('#subject_type').change(function() {
		subjectTypeChangeEvent();
	});
	
	// Add change function on question select
	$('#settings_question').change(function() {
 	 	var surveyId = $('#settings_survey option:selected').val();
 	 	var qId = $('#settings_question option:selected').val();
 	 	var question = $('#settings_question option:selected').text();
 	 	questionChangeEvent(surveyId, qId, question);
 	 });
	
	  // Change event on group select
	 $('#settings_group').change(function() {	
	 	var sId = $('#settings_survey option:selected').val();
 		var groupId = $('#settings_group option:selected').val();
		if(gSurveyControlView.type === "map") {
			setRegionLabelList();		// Maps are grouped by regions not questions
		} else {
	 		groupChangeEvent(sId, groupId);
		}
	 });
	 
	 // Flatpickr date pickers
	 flatpickr('#from_date', { dateFormat: 'Y-m-d', allowInput: true });
	 flatpickr('#to_date', { dateFormat: 'Y-m-d', allowInput: true });

	 getUsers();

	 /*
	  * Question filter
	  */
	$('#filter_button').click(function(e) {
		e.preventDefault();
		$("#filter_controls").show();
	});
	
	  // Change event on question filter
	 $('#filter_question').change(function() {	
	 	var sId = $('#settings_survey option:selected').val();
		var qId = $('#filter_question option:selected').val();
		var language = $('#settings_language option:selected').val();

		var qInfo = getQuestionInfo(sId, language, qId);
		
		$('#filter_value').empty(); 
		$('#filter_button').removeClass('hasfilter');
		gFilterRequest++;		// Discard any response still in flight for the previous question
		if(qId != -1 && qInfo) {
			getFilterValues(sId, qId, undefined, qInfo.type, language);
		}
	 });
	 
	  // Filter clear
	 $('#filter_clear').click(function() {	
		 gFilterRequest++;
		 $('#filter_question').val(-1);
		 $('#filter_value').empty(); 
		 $('#filter_button').removeClass('hasfilter');
		 $('#filter_controls').hide();
		 return false;
	 });
	 
});

//Handle click on settings button
function showSettings($this) {
	
	globals.gViewIdx = $this.attr("value");
	
	var views = globals.gSelector.getViews();
	
	gSurveyControlView = copyView(views[globals.gViewIdx]);		// Get a copy of the current view
	
	getViewData(gSurveyControlView);
	setSurveyViewControl(gSurveyControlView);		// Set the values in the settings dialog from the view
	
	bootstrap.Modal.getOrCreateInstance(document.getElementById('p_settings')).show();

}

/*
 * Copy a view
 */
function copyView(v) {
	var cp = {
			type: v.type,
			title: v.title,
			timeGroup: v.timeGroup,
			tableCount: v.tableCount,
			table: v.table,
			state: v.state,
			seq: v.seq,
			sName: v.sName,
			sId: v.sId,
			uId: v.uId,
			region: v.region,
			question: v.question,
			qId_is_calc: v.qId_is_calc,
			qId: v.qId,
			pId: v.pId,
			layerId: v.layerId,
			lang: v.lang,
			key_words: v.key_words,
			id: v.id,
			groupType: v.groupType,
			groupQuestionText: v.groupQuestionText,
			groupQuestionId: v.groupQuestionId,
			fromDate: v.fromDate,
			toDate: v.toDate,
			fn: v.fn,
			filter: v.filter,
			dateQuestionId: v.dateQuestionId,
        	advanced_filter: v.advanced_filter,
			subject_type: v.subject_type,
		    inc_ro: v.inc_ro,
		    tShowMeta: v.tShowMeta,
		    tWrapText: v.tWrapText,
			geomFormQuestions: v.geomFormQuestions,
		    selectedGeomQuestion: v.selectedGeomQuestion,
		    chartType: v.chartType,
		    mapOption: v.mapOption
	};
	
	return cp;
}

/*
 * Set the values in the settings dialog from the view
 */
function getViewData(view) {

	if(view.type) {
		$('#settings_type').val(view.type);
		var typeIcons = { map: 'fa-map', table: 'fa-table', graph: 'fa-chart-bar', media: 'fa-camera' };
		$('#settings_type_icon').attr('class', 'fas ' + (typeIcons[view.type] || 'fa-map') + ' me-2');
	}
	
	// Set the survey selector
	var surveyList = globals.gSelector.getSurveyList();
	if(!surveyList) {	// Surveys have not yet been retrieved
		getViewSurveys(view);
	} 
	
	$('#settings_title').val(view.title);
	$('#settings_inc_ro').prop('checked', view.inc_ro);
	$('#settings_show_meta').prop('checked', view.tShowMeta !== false);
	$('#settings_wrap_text').prop('checked', view.tWrapText !== false);
	
	// Set the survey meta data
	var sMeta = globals.gSelector.getSurvey(view.sId);
	if(!sMeta) {
		getSurveyMetaSE(view.sId, undefined, false, true, true, view.dateQuestionId, undefined);
	} else {
		addFormPickList(sMeta);
		addDatePickList(sMeta);
		addGeomPickList(sMeta);
	}
	
	// Get the languages 
	var surveyLanguages = globals.gSelector.getSurveyLanguages(view.sId);
	if(!surveyLanguages) {	
		getViewLanguages(view);
	} else {
		setSurveyViewLanguages(surveyLanguages, view.lang, '#settings_language', false);
		setSurveyViewLanguages(surveyLanguages, view.lang, '#export_language', true);
	}
	
	/*
	 * Get the question meta data
	 */
	if(view.qId != "-1") {
		if(!view.qId_is_calc) {
			var qMeta = globals.gSelector.getQuestion(view.qId, view.lang);
			if(!qMeta) {
				getQuestionMeta(view.sId, view.qId, view.lang, view);
			} else {
				setQ1Functions(qMeta.type, view.type, view.fn);
			}
		} else {
			view.qId = "s:" + view.qId;
			if(view.sId != "-1") {
				var qMeta = getCalculationQMeta(view.sId, view.lang, view.qId);
				setQ1Functions(qMeta.type, undefined, "average");	
			}
		}
	}
	if(view.groupQuestionId != "-1") {
		var qMeta = globals.gSelector.getQuestion(view.groupQuestionId, view.lang);
		if(!qMeta) {
			getGroupMeta(view.sId, view.groupQuestionId, view.lang);
		}
	}

	/*
	 * Get the list of questions
	 */
	if(view.sId != "-1") {
		var questions = globals.gSelector.getSurveyQuestions(view.sId, view.lang);
		var setGroupList = false;
		if(view.type != "map") {
			setGroupList = true;
		}
		
		if(!questions) {	

			getQuestionList(view.sId, view.lang, view.qId, view.groupQuestionId, undefined, setGroupList, view, undefined, undefined, undefined, undefined);
		} else {
			setSurveyViewQuestions(questions, view.qId, view, undefined, undefined, undefined);
			if(setGroupList) {
				setSurveyViewQuestionGroups(questions, view.groupQuestionId);
			}
		}
	} else {
		setSurveyViewQuestions(undefined, undefined, undefined, undefined, undefined, undefined, undefined);
	}
	
	/*
	 * Get the regions a map can be grouped by
	 */
	if(view.type == "map") {
		getViewRegions(view.sId, view.region);
	} else {
		$('.region_label_row').hide();
	}
		
	// Enable the timeseries select if appropriate
	if((view.qId != "-1") && (view.type === "map" || view.type === "graph" || view.type === "table")) {
		if(typeof view.timeGroup === "undefined") {
			view.timeGroup = "none";
		}
		$('#time_group').prop("disabled", false).val(view.timeGroup);
		
	} else {
		$('#time_group').prop("disabled", true).val("none");
	}
	
	// Set the date question id if appropriate
	if(typeof view.dateQuestionId !== "undefined" && view.dateQuestionId != 0) {
		$('#settings_date_question,#usage_settings_date_question').val(view.dateQuestionId);
	}
	
	// Set the from and to dates  if appropriate	
	//$('#from_date').datepicker("setDate", view.fromDate);
	//$('#to_date').datepicker("setDate", view.toDate);
	$('#from_date').val(view.fromDate);
	$('#to_date').val(view.toDate);
}

// Panel type has changed
function typeChangeEvent(type) {
	
	var qId = $('#settings_question option:selected').val();
	var surveyId = $('#settings_survey option:selected').val();
	var language = $('#settings_language option:selected').val();
	var questions;
	
	var	oldType = gSurveyControlView.type;
	gSurveyControlView.type = type;
	if(oldType === "map") {
		gSurveyControlView.groupQuestionId = undefined;
	}

	/*
	 * Hide / show panel type dependent fields
	 */
	$('.map_only, .table_only, .graph_only').hide();
	if(type === "table") {
		$('.table_only').show();
	} else if(type === "map") {
		$('.map_only', '#p_settings').show();
	} else if(type === "graph") {
		$('.graph_only').show();
	}
	
	if(type == "map") {
		$('#settings_group').prop("disabled", false);
		getViewRegions(surveyId, gSurveyControlView.region);
		
		// Set the geometry question 
		if(qId != "-1") {
			if(qId.indexOf(":") < 0) {
				var qMeta = globals.gSelector.getQuestion(qId, language);
				getGeometryQuestion(surveyId, qMeta.f_id);
			} else {
				var qMeta = getCalculationQMeta(surveyId, language, qId);
				getGeometryQuestion(surveyId, qMeta.f_id); 
			}
		}

	} else {
		 	 
		questions = globals.gSelector.getSurveyQuestions(surveyId, language);
		if(questions) {
			setSurveyViewQuestionGroups(questions, gSurveyControlView.groupQuestionId);
		} else {
			setSurveyViewQuestionGroups();	// Clear the existing list
		}
		$('#display_panel').val("-1");					// Only maps can be displayed on a different panel to the one on which they are specified
		$('.region_label_row').hide();
	}
	
	// Enable the timeseries select if appropriate
	if((qId != "-1") && (type === "map" || type === "graph" || type === "table")) {
		$('#time_group').prop("disabled", false);
	} else {
		$('#time_group').prop("disabled", true).val("none");
	}
	
}

//Selected survey has changed
function surveyChangeEvent(sId) {
	
	// Get the survey meta data
	var surveyMeta = globals.gSelector.getSurvey(sId);
	if(!surveyMeta) {
		getSurveyMetaSE(sId, undefined, false, false, true, undefined, undefined);
	} else {
		addDatePickList(surveyMeta);
		addGeomPickList(surveyMeta);
	}
	
	// Get the languages for this survey
	var languages = globals.gSelector.getSurveyLanguages(sId);
	var setGroupList = false;
	if(gSurveyControlView.type != "map") {
		setGroupList = true;
	}
	
	if(!languages) {
		getLanguageList(sId, languageChangeEvent, false, undefined, setGroupList);		// Retrieve the languages and questions for the default language
	} else {
		setSurveyViewLanguages(languages, undefined, '#settings_language', false);
		setSurveyViewLanguages(languages, undefined, '#export_language', true);
		var questions = globals.gSelector.getSurveyQuestions(sId, languages[0].name);
		if(!questions) {
			getQuestionList(sId, languages[0].name, "-1", "-1", undefined, setGroupList, undefined, undefined, undefined, undefined, undefined);	// Default language to the first in the list
		} else {
			setSurveyViewQuestions(questions, undefined, undefined, undefined, undefined, undefined, undefined);
			if(setGroupList) {
				setSurveyViewQuestionGroups(questions);
			}
		}
		
	}

	gSurveyControlView.sId = sId;

	if(gSurveyControlView.type == "map") {
		getViewRegions(sId);
	}
	$('#settings_group').prop("disabled", gSurveyControlView.type != "map").val("-1");	// A map can be grouped by regions without a question
	$('#q1_function').prop("disabled", true).val("none");
	$('.select_only', '#p_settings').hide();
	$('#time_group').prop("disabled", true).val("none");


}


//Selected language has changed
function languageChangeEvent() {
	
	var sId = $('#settings_survey option:selected').val();
	var language = $('#settings_language option:selected').val();
	var qList = globals.gSelector.getSurveyQuestions(sId, language);
	
	var setGroupList = false;
	if(gSurveyControlView.type != "map") {
		setGroupList = true;
	}
	
	if(!qList) {
		getQuestionList(sId, language, "-1", "-1", undefined, setGroupList, undefined, undefined, undefined, undefined, undefined);
	} else {
		setSurveyViewQuestions(qList, undefined, undefined, undefined, undefined, undefined, undefined);
		if(setGroupList) {
			setSurveyViewQuestionGroups(qList);
		}
}

}

//Selected language has changed
function subjectTypeChangeEvent() {

	var subjectType = $('#subject_type option:selected').val();

	$('.subject_survey_only, .subject_user_only, .subject_user_location_only').hide();
	if(subjectType === "survey") {
		$('.subject_survey_only').show();
		// Keep fields for other panel types hidden
		$('.map_only, .table_only, .graph_only').filter('.subject_survey_only')
			.not('.' + $('#settings_type').val() + '_only').hide();
	} else if(subjectType === "user") {
		$('.subject_user_only').show();
	} else {
		$('.subject_user_location_only').show();
	}
}

// Selected question has changed
function questionChangeEvent(sId, qId, question) {

	var type = $('#settings_type option:selected').val(),
		language,
		qMeta;
	
	if(qId == "-1") {	
		// Disable question level filters, a map can still be grouped by regions to count its records
		if(type !== "map") {
			$('#settings_group').val("-1");
			$('#settings_group').prop("disabled", true);
		}
		$('#q1_function').prop("disabled", true).val("none");
		$('.select_only', '#p_settings').hide();
		$('#time_group').prop("disabled", true).val("none");
		
	} else {
		
		gSurveyControlView.type = type;
		language = $('#settings_language option:selected').val();
		if(qId.indexOf(":") < 0) {	
		
			// Not an SSC question
			// Get the question meta data

			qMeta = globals.gSelector.getQuestion(qId, language);
			if(!qMeta) {
				 getQuestionMeta(sId, qId, language, gSurveyControlView);
			 } else {
				if(gSurveyControlView.type == "map") {
					getGeometryQuestion(sId, qMeta.f_id);
				} 
				setQ1Functions(qMeta.type, undefined, "percent");
			 }
		} else {
			qMeta = getCalculationQMeta(sId, language, qId);
			getGeometryQuestion(sId, qMeta.f_id); 
			setQ1Functions(qMeta.type, undefined, "average");
		}
		// Enable question group bys
		$('#settings_group').prop("disabled", false);
		$('#q1_function').prop("disabled", false);
		
		// Enable the timeseries select if appropriate
		if(type === "map" || type === "graph" || type === "table") {
			$('#time_group').prop("disabled", false);
		} 

	}

}

function getCalculationQMeta(sId, lang, qId) {
	var questionList = globals.gSelector.getSurveyQuestions(sId, lang),
		i,
		qMeta = {
			type: "decimal",
			f_id: "-1"
		};
	
	if(typeof questionList !== "undefined" && questionList) {
		for(i = questionList.length - 1; i >= 0; i--) {
			if(questionList[i].id === qId) {
				qMeta.f_id = questionList[i].f_id;
				qMeta.type = questionList[i].type;
				qMeta.fn = questionList[i].fn;
				break;
			}
		}
	}
	return qMeta;
}

// Get the geometry group. Use (in preferential order)
// 	1) the geo question in the question's form
// 	2) the geo question in the top level form
// 	3) Show an alert if no suitable geometry question exists
function getGeometryQuestion(sId, f_id) {
	var sMeta = globals.gSelector.getSurvey(sId);
	var geomId = null;
	
	// First try to get the geometry id from the question form
	if(typeof sMeta !== "undefined" && typeof sMeta.forms !== "undefined") {
		$.each(sMeta.forms, function(j, item) {
			if(item.f_id == f_id && item.geom) {
				geomId = item.geom_id;
			}
		});
	
		// Then try to get geometry from the top level form
		if(geomId == null) {
			$.each(sMeta.forms, function(j, item) {
				if(item.p_id == 0 && item.geom) {
					geomId = item.geom_id;
				}
			});
		}
		
		// We are not fussy! Try to get the geometry from any other form in the survey
		if(geomId == null) {
			$.each(sMeta.forms, function(j, item) {
				if(item.geom) {
					geomId = item.geom_id;
				}
			});
		}
	}
	
	if(geomId != null) {
		gSurveyControlView.geometryQuestion = geomId;
		var language = $('#settings_language option:selected').val();
		var groupMeta = globals.gSelector.getQuestion(geomId, language);
		if(!groupMeta) {
			getGroupMeta(sId, geomId, language);
		}
	} else {
		// alert("Could not find a location question in order to position the results on the map");  // Do we need an alert?
	}
}

//Selected group by has changed
function groupChangeEvent(sId, groupId) {
	
	var language, groupMeta;
	
	// Get the meta data for this group
	if(groupId != "-1") {
		language = $('#settings_language option:selected').val();
		groupMeta = globals.gSelector.getQuestion(groupId, language);
		if(!groupMeta) {
			 getGroupMeta(sId, groupId, language);
		}
	} 
}

/*
 * A panel with no survey gets the only survey there is to choose
 */
function selectOnlySurvey(view) {
	if(view !== gSurveyControlView || (view.sId && view.sId != -1)) {
		return;
	}
	var $options = $('#settings_survey option').filter(function() {
		return $(this).val() != -1;
	});
	if($options.length === 1) {
		$('#settings_survey').val($options.val()).trigger('change');
	}
}

//Set the state of the survey view control according to the view
function setSurveyViewControl(view) {

	var i;
	$('#settings_survey').prop("disabled", false);
	if(view.sId) {
		$('#settings_survey').val(view.sId);
	}
	selectOnlySurvey(view);

	if(view.geomFormQuestions) {
		for(i = 0; i < view.geomFormQuestions.length; i++) {
			$('#geomSettingsForm_' + view.geomFormQuestions[i].form).val(view.geomFormQuestions[i].question);
		}
	}

	$('#settings_user').prop("disabled", false);
	if(view.uId) {
		$('#settings_user').val(view.uId);
	}
	
	$('#settings_language').prop("disabled", false);
	if(view.lang) {
		$('#settings_language').val(view.lang);
	}
	
	// Display Panel and other map specific fields
	var views = globals.gSelector.getViews();
	var $display_panel = $('#display_panel');
	$display_panel.empty().append('<option value="-1">' + localise.set["a_tc"] + '</option>');
	for (i = 0; i < views.length; i++) {
		if(views[i].pId != view.pId && views[i].type == "map" && views[i].layerId < 1) {
			if(views[i].state !== "deleted") {
				$display_panel.append('<option value="' + views[i].id + '">' + htmlEncode(views[i].title) + '</option>');
			}
		}
	}

	// Subject type
	if(!view.subject_type) {
		view.subject_type = "survey";
	}
	$('.subject_survey_only, .subject_user_only, .subject_user_location_only').hide();
	if(view.subject_type === "survey") {
		$('.subject_survey_only').show();

		/*
		 * Enable view type specific questions
		 */
		$('.map_only, .table_only, .graph_only').hide();
		if(view.type === "map") {
			$('.map_only').show();
			$display_panel.val(view.layerId);
		} else if(view.type === "table") {
			$('.table_only').show();
		} else if(view.type === "graph") {
			$('.graph_only').show();
		}
	} else if(view.subject_type === "user") {
		$('.subject_user_only').show();
	} else {
		$('.subject_user_location_only').show();
	}

	$('#subject_type').val(view.subject_type);
	
	// Question
	$('#settings_question').removeAttr("disabled");
	if(view.qId && view.qId != "-1") {
		$('#settings_question').val(view.qId);	
		$('#q1_function').val(view.fn);	
		$('#settings_group').prop("disabled", false);
		$('#q1_function').prop("disabled", false);
	} else {
		$('#settings_question').val("-1");
		$('#settings_group').prop("disabled", view.type != "map");
		$('#q1_function').prop("disabled", true);
		$('.select_only', '#p_settings').hide();
}


	// Group, a map's regions are selected when they have loaded
	if(view.type != "map") {
		if(view.groupQuestionId) {
			$('#settings_group').val(view.groupQuestionId);
		} else {
			$('#settings_group').val("-1");
		}
	}

	// Chart type (graph only)
	$('#chart_type').val(view.chartType || 'histogram');

	// Filter
	setFilterFromView(view);
    $('#set_ad_filter').val(view.advanced_filter);

}

/*
 * Populate the survey drop down list
 */
function setSurveyViewSurveys(surveyList, sId, elem) {

	var $surveySelect = $(elem);
	$surveySelect.empty();
	$surveySelect.append('<option value="-1">' + localise.set["c_none"] + '</option>');	    // Default is no survey selected
	$.each(surveyList, function(j, item) {
		if(!item.readOnlySurvey) {
			$surveySelect.append('<option value="' + item.id + '">' + htmlEncode(item.displayName) + '</option>');
		}
	});
	
	$surveySelect.val(sId);
}

/*
 * Set the regions a map can be grouped by, the survey bundle's grids and the survey's polygon questions
 * A region is saved as grid:{id} or shape:{question}:{label question}
 */
function setSurveyViewRegions(list, region, sId) {

	var $regionSelect = $('#settings_group');

	gRegionList = list;
	$regionSelect.empty().append(regionOptions(list, sId));
	selectRegion($regionSelect, region);
	gSurveyControlView.region = region;
	setRegionLabelList(regionLabelOf(region));
}

/*
 * The options of a Group by select for a map, from GET /surveyKPI/regions
 * A grid's value is grid:{id} and a polygon question's is shape:{survey ident}:{question}
 */
export function regionOptions(list, sId) {
	var h = [],
		idx = -1;

	h[++idx] = '<option value="-1">' + htmlEncode(localise.set["c_none"]) + '</option>';
	if(list.grids && list.grids.length > 0) {
		h[++idx] = '<optgroup label="' + htmlEncode(localise.set["a_hex_grids"]) + '">';
		$.each(list.grids, function(j, item) {
			h[++idx] = '<option value="grid:' + htmlEncode(item.id) + '">' + htmlEncode(item.name + " (" + item.cell_size + "m)") + '</option>';
		});
		h[++idx] = '</optgroup>';
	}
	if(list.shapes && list.shapes.length > 0) {
		h[++idx] = '<optgroup label="' + htmlEncode(localise.set["a_polygons"]) + '">';
		$.each(list.shapes, function(j, item) {
			var text = item.sId == sId ? item.question : item.survey + " : " + item.question;		// Another survey in the bundle
			h[++idx] = '<option value="shape:' + htmlEncode(item.sIdent + ":" + item.question) + '">' + htmlEncode(text) + '</option>';
		});
		h[++idx] = '</optgroup>';
	}
	if(list.overlays && list.overlays.length > 0) {
		h[++idx] = '<optgroup label="' + htmlEncode(localise.set["a_overlays"]) + '">';
		$.each(list.overlays, function(j, item) {
			h[++idx] = '<option value="overlay:' + htmlEncode(item.id) + '">' + htmlEncode(item.name) + '</option>';
		});
		h[++idx] = '</optgroup>';
	}
	return h.join('');
}

/*
 * Select a saved region, None if it has been deleted
 * A region is saved as grid:{id} or shape:{survey ident}:{question}:{label question}.  Panels saved before
 * polygons could come from another survey hold shape:{question}:{label question}, the panel's own survey
 * is listed first so its question is the first match
 */
export function selectRegion($select, region) {
	var parts = (region || "").split(":"),
		value = "-1";

	if(parts[0] === "grid") {
		value = "grid:" + parts[1];
	} else if(parts[0] === "overlay") {
		value = "overlay:" + parts[1];
	} else if(parts[0] === "shape" && parts.length >= 4) {
		value = "shape:" + parts[1] + ":" + parts[2];
	} else if(parts[0] === "shape") {
		$select.find('option').each(function() {
			var v = $(this).val();
			if(value === "-1" && v.indexOf("shape:") === 0 && v.split(":")[2] === parts[1]) {
				value = v;
			}
		});
	}
	$select.val(value);
	if(!$select.val()) {
		$select.val("-1");
	}
}

/*
 * The label question of a saved region
 */
export function regionLabelOf(region) {
	var parts = (region || "").split(":");
	if(parts[0] === "overlay") {
		return parts[2] || "";		// The question matched to the overlay's names, location if empty
	}
	if(parts[0] !== "shape") {
		return undefined;
	}
	return parts.length >= 4 ? parts[3] : parts[2];
}

/*
 * The options of a Label select, the questions that can name a survey's polygons
 */
export function regionLabelOptions(questions) {
	var h = [],
		idx = -1;

	h[++idx] = '<option value="">' + htmlEncode(localise.set["c_none"]) + '</option>';
	$.each(questions || [], function(j, item) {
		if(item.type && !item.type.startsWith("geo") && item.type !== "begin group" && item.type !== "end group"
				&& item.type !== "begin repeat" && item.type !== "image" && item.type !== "audio" && item.type !== "video") {
			h[++idx] = '<option value="' + htmlEncode(item.name) + '">' + htmlEncode(item.name + " : " + (item.q || "")) + '</option>';
		}
	});
	return h.join('');
}

/*
 * True if the value of a Group by select is a map overlay, overlay:{id}
 */
export function isOverlay(value) {
	return (value || "").indexOf("overlay:") === 0;
}

/*
 * The options of a Match by select, for a map grouped by an overlay: the panel's location, or a question whose
 * answer is the name of an overlay polygon
 */
export function regionMatchOptions(questions) {
	var h = [],
		idx = -1;

	h[++idx] = '<option value="">' + htmlEncode(localise.set["a_match_loc"]) + '</option>';
	$.each(questions || [], function(j, item) {
		if(item.type === "string" || item.type === "select1" || item.type === "calculate" || item.type === "int"
				|| item.type === "server_calculate" || item.type === "barcode") {
			h[++idx] = '<option value="' + htmlEncode(item.name) + '">' + htmlEncode(item.name + " : " + (item.q || "")) + '</option>';
		}
	});
	return h.join('');
}

/*
 * Get the questions of the survey that holds the polygons selected in a Group by select, value is
 * shape:{survey ident}:{question}, then call show with them.  For an overlay, overlay:{id}, they are the
 * questions of the panel's own survey, sId
 */
var gRegionQuestions = {};
export function getRegionLabelQuestions(list, value, show, sId) {
	var ident = (value || "").split(":")[1],
		shape,
		i;

	if(isOverlay(value)) {
		shape = { sId: sId };
	}
	for(i = 0; !shape && list && list.shapes && i < list.shapes.length; i++) {
		if(list.shapes[i].sIdent === ident) {
			shape = list.shapes[i];
		}
	}
	if(!shape || !shape.sId) {
		show([]);
	} else if(gRegionQuestions[shape.sId]) {
		show(gRegionQuestions[shape.sId]);
	} else {
		$.ajax({
			url: "/surveyKPI/languages/" + shape.sId,
			dataType: 'json',
			cache: false,
			success: function(languages) {
				var lang = (languages && languages.length > 0) ? (languages[0].name || languages[0]) : "none";
				$.ajax({
					url: "/surveyKPI/questionList/" + shape.sId + "/" + encodeURIComponent(lang) + "?exc_read_only=false",
					dataType: 'json',
					cache: false,
					success: function(questions) {
						gRegionQuestions[shape.sId] = questions;
						show(questions);
					}
				});
			}
		});
	}
}

/*
 * Show the label question select when the map is grouped by polygons
 */
var gRegionList;
function setRegionLabelList(label) {

	var value = $('#settings_group').val() || "",
		overlay = isOverlay(value);

	if(value.indexOf("shape:") !== 0 && !overlay) {
		$('.region_label_row').hide();
		return;
	}
	getRegionLabelQuestions(gRegionList, value, function(questions) {
		var $label = $('#settings_region_label');
		$label.empty().append(overlay ? regionMatchOptions(questions) : regionLabelOptions(questions));
		$label.val(label || "");
		if(!$label.val()) {
			$label.val("");
		}
		$('.region_label_row label').text(localise.set[overlay ? "a_match_by" : "a_region_label"]);
		$('.region_label_row').show();
	}, $('#settings_survey').val() || gSurveyControlView.sId);
}

//Set the group list in the survey view control
function setSurveyViewQuestionGroups(list, groupId) {
	"use strict";
	
	var $groupSelect = $('#settings_group'),
		label;
	$groupSelect.empty();
	$groupSelect.append('<option value="-1">' + localise.set["c_none"] + '</option>');
	if(typeof list !== "undefined") {
		$.each(list, function(j, item) {
			if(typeof item.q === "undefined") {
				label = "";
			} else {
				label = item.q;
			}

			if(typeof item.type !== "undefined" && item.type !== "dateTime" && item.type !== "date" 
					&& item.type !== "time" && item.name !== "_task_key") {
				$groupSelect.append('<option value="' + item.id + '">' + htmlEncode(item.name + " : " + label) + '</option>');
			}
		});
	}
	
	if(!groupId) {
		groupId = "-1";
	}
	$groupSelect.val(groupId);
}
 
// Refresh the data, clears the cache and reloads data from the server
function refreshAnalysisData() {

	globals.gSelector.clearDataItems();	// clear any cached data
	globals.gSelector.clearSurveys();	// Clear the list of surveys and survey definitions
	
	// Get the view list
	var // dbList = $( "#db_list" ).sortable("toArray"), nodbl
		views = globals.gSelector.getViews(),
		i, j, idx,
		multiLayerMaps = [];
	
	for(i = 0; i < views.length; i++) {
		if(views[i].state != "deleted") {
			getData(views[i]);		// Add the data	
		}
	}
	
}

// Refresh the maps and charts only - called when doing automated refresh
function autoRefreshAnalysisData() {

	//globals.gSelector.clearDataItems();	// clear any cached data
	//globals.gSelector.clearSurveys();	// Clear the list of surveys and survey definitions

	// Get the view list
	var	views = globals.gSelector.getViews(),
		i, j, idx,
		multiLayerMaps = [];

	for(i = 0; i < views.length; i++) {
		if(views[i].state != "deleted") {
			if(views[i].type == "graph" || views[i].type == "map"
					|| views[i].subject_type === "user_locations") {
				getData(views[i], true);		// Add the data
			}
		}
	}

}

//Get the data for the specified view
export function getData(view, nocache) {

	if(view.subject_type === "survey") {
		if (view.qId != "-1" || (view.type === "map" && /^(grid|shape|overlay):/.test(view.region || ""))) {
			getResults(view);			// Question level results, or a count of the records in each region

		} else {				// Whole of survey results
			var sMeta = globals.gSelector.getSurvey(view.sId);
			if (!sMeta) {
				getSurveyMetaSE(view.sId, view, true, false, true, view.dateQuestionId, undefined);
			} else {
				addDatePickList(sMeta);
				getSurveyDataSE(view.sId, view);
			}
		}
	} else if(view.subject_type === "user") {
		getUserData(view, 0);       // Start from the first record, a map also draws the user's trail

	} else if(view.subject_type === "user_locations") {
		getUserLocationsData(view, 0, nocache);
	}
}

// Populate the list of available functions
function setQ1Functions(type, panelType, defValue) {
	
	var $fnElem = $('#q1_function'),
		pType,
		h =[],
		idx = -1;
	
	$fnElem.empty();
	h[++idx] = '<option value="none">' + localise.set["c_none"] + '</option>';
	if(type.substring(0, 6) === "select") {
		
		// For select questions the default value should not be "none". Override it here.
		if(defValue === "none") {
			defValue = "percent";
		}
		
		h[++idx] = '<option value="count">' + localise.set["count"] + '</option>';
		h[++idx] = '<option value="percent">' + localise.set["percent"] + '</option>';
	
		if(!panelType) {
			pType = $('#settings_type option:selected').val();
		} else {
			pType = panelType;
		}

	} else if(type === "int" || type === "decimal"){
		
		// For these questions the default value should not be "percent" if there is a group by.
		if(defValue === "percent") {
			defValue = "average";
		}
		h[++idx] = '<option value="average">' + localise.set["average"] + '</option>';
		h[++idx] = '<option value="total">' + localise.set["c_total"] + '</option>';

	} else if(type === "calculate" || type === "string" || type === "server_calculate"){
		h[++idx] = '<option value="count">' + localise.set["count"] + '</option>';
		h[++idx] = '<option value="percent">' + localise.set["percent"] + '</option>';
		h[++idx] = '<option value="average">' + localise.set["average"] + '</option>';
		h[++idx] = '<option value="total">' + localise.set["c_total"] + '</option>';
	}

	$fnElem.append(h.join(''));
	
	$fnElem.val(defValue);	
}

/*
 * Set the filter dialog values from the filter string stored in the view
 */
window.setFilterFromView = setFilterFromView;
function setFilterFromView(view) {
	// Set the filter if the question list has already been loaded
	if(typeof view.filter !== "undefined") {
		var filterObj = JSON.parse(view.filter);
		if(filterObj.qId != -1) {
			$('#filter_question').val(filterObj.qId);
			getFilterValues(view.sId, filterObj.qId, filterObj.value, filterObj.qType, view.lang);
		} else {
			gFilterRequest++;
			$('#filter_value').empty(); 
			$('#filter_button').removeClass('hasfilter');
			$('#filter_controls').hide();
			$('#filter_question').val(-1);
		}
	} else {
		gFilterRequest++;
		$('#filter_value').empty(); 
		$('#filter_button').removeClass('hasfilter');
		$('#filter_controls').hide();
		$('#filter_question').val(-1);
	}
}

/*
 * Get unique values for the filter
 */
var gFilterRequest = 0;		// Only the latest filter value request may update the controls

function getFilterValues(sId, qId, value, qType, language) {

	if(typeof qType !== "undefined") {
		var requestId = ++gFilterRequest;
		if(qType === "select" || qType === "select1") {
			getSelectOptions(sId, qId, value, language, requestId);
		} else {
			getTextValues(sId, qId, value, requestId);
		}
	}
}


/*
 * Retrieve the text values for filter from the server
 */
function getTextValues(sId, qId, value, requestId) {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/review/" + sId+ "/results/distinct/" + qId + "?sort=asc",
		dataType: 'json',
		cache: false,
		success: function(data) {
			
			removeHourglass();
			if(handleLogout(data) && requestId === gFilterRequest) {
				$('#filter_button').addClass('hasfilter');
				$('#filter_controls').show();
				updateFilterOptions(data, value, false);
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					console.log("Error: Failed to get values for question filter: " + err);
					alert(xhr.responseText);  // Alerts htmlencode text already
				}
			}
		}
	});	
}

/*
 * Retrieve the select options for filter from the server
 */
function getSelectOptions(sId, qId, value, language, requestId) {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/optionList/" + sId+ "/" + language + "/" + qId,
		dataType: 'json',
		cache: false,
		success: function(data) {
			
			removeHourglass();
			if(handleLogout(data) && requestId === gFilterRequest) {
				$('#filter_button').addClass('hasfilter');
				$('#filter_controls').show();
				updateFilterOptions(data, value, true);
			}
		},
		error: function(xhr, textStatus, err) {
			removeHourglass();
			if(handleLogout(xhr.responseText)) {
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					console.log("Error: Failed to get values for question filter: " + err);
				}
			}
		}
	});	
}

/*
 * Update the list of filter options with the data retrieved from the server
 */
function updateFilterOptions(data, value, isSelect) {

	if (!data) return;

	var	$elem = $('#filter_value'),
		i,
		h = [],
		idx = -1;
	$elem.empty();

	if(isSelect) {
		var sortedList = data.slice();
		sortedList.sort(function(a, b) {
			var nameA = a.label.toLowerCase();
			var nameB = b.label.toLowerCase();

			if (nameA < nameB) {
                return -1;
            }
            if (nameA > nameB) {
                return 1;
            }
            return 0;
		});
        for (i = 0; i < sortedList.length; i++) {
            h[++idx] = '<option value="';
			h[++idx] = sortedList[i].value;
            h[++idx] = '">';
			h[++idx] = htmlEncode(sortedList[i].label);
            h[++idx] = '</option>';
        }
	} else {
        for (i = 0; i < data.length; i++) {
            h[++idx] = '<option value="';
			h[++idx] = htmlEncode(data[i].text);
            h[++idx] = '">';
			h[++idx] = htmlEncode(data[i].text);
            h[++idx] = '</option>';
        }
}

	$elem.append(h.join(''));
			
	if(typeof value !== "undefined") {
		$('#filter_value').val(value);
	}
}

/*
 * Get the list of available surveys
 */
function getViewSurveys (view) {
		
	var url = surveyList();

	if(typeof url !== "undefined") {
		addHourglass();
		$.ajax({
			url: url,
			cache: false,
			dataType: 'json',
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					globals.gSelector.setSurveyList(data);
					if (view) {
						setSurveyViewSurveys(data, view.sId, '#settings_survey, #export_survey, #survey_to_update, #form_select');
						selectOnlySurvey(view);
					}
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
		              return;  // Not an error
				} else {
					$('#status_msg_msg').empty().text("Error: Failed to get a list of surveys");
					bootstrap.Modal.getOrCreateInstance(document.getElementById('status_msg')).show();
				}
			}
		});		
	}
}

/*
 * Get the regions a map of the survey can be grouped by
 */
function getViewRegions(sId, region) {

	if(!sId || sId == "-1") {
		setSurveyViewRegions({}, region, sId);
		return;
	}
	$.ajax({
		url: "/surveyKPI/regions?sId=" + encodeURIComponent(sId),
		dataType: 'json',
		cache: false,
		success: function(data) {
			setSurveyViewRegions(data, region, sId);
		},
		error: function(xhr, textStatus, err) {
			if(xhr.readyState == 0 || xhr.status == 0) {
	              return;  // Not an error
			} else {
				setSurveyViewRegions({}, region, sId);
			}
		}
	});		
}

/*
 * Get the list of users from the server
 */
function getUsers(projectId) {
	var $users = $('#settings_user'),
		i, user,
		h = [],
		idx = -1;

	$users.empty();
	$.ajax({
		url: "/surveyKPI/userList/simple",
		cache: false,
		success: function (data) {

			if(data) { for (i = 0; i < data.length; i++) {
				user = data[i];

				h[++idx] = '<option value="';
				h[++idx] = user.id;
				h[++idx] = '">';
				h[++idx] = htmlEncode(user.ident + " - " + user.name);
				h[++idx] = '</option>';
			} }
			$users.append(h.join(''));
		},
		error: function (xhr, textStatus, err) {
			if (xhr.readyState == 0 || xhr.status == 0) {
				return;  // Not an error
			} else {
				alert(err);
			}
		}
	});
}

export { copyView, getGeometryQuestion, getViewSurveys, setQ1Functions, setSurveyViewQuestionGroups, setSurveyViewSurveys, showSettings, refreshAnalysisData };
